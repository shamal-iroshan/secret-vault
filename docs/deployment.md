# Deployment

The vault ships as one Docker image: static files served by **unprivileged nginx** (runs as uid 101, listens on port **8080**).

```
ghcr.io/shamal-iroshan/secret-vault:latest
```

**You need:**
- a Linux server with Docker and Docker Compose
- a domain name
- **HTTPS**, because the browser's WebCrypto and clipboard APIs only work over HTTPS (or on `localhost`)

Before you start, finish [Supabase setup](supabase-setup.md) and set your domain as the **Site URL** in Supabase Auth ([URL configuration](supabase-setup.md#5-url-configuration)).

> **Moving from the Firebase version?** Before switching, open the old deployment and export an encrypted backup (**Settings → Backup → Export**). After the new deployment is running and you've created your key, import it (**Settings → Backup → Import**) with the passphrase the backup was made with.

---

## 1. Install Docker

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER    # log out and back in
```

## 2. Create the app folder

```bash
mkdir -p ~/vault && cd ~/vault
curl -O https://raw.githubusercontent.com/shamal-iroshan/secret-vault/main/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/shamal-iroshan/secret-vault/main/.env.example
nano .env          # fill in your values (see configuration.md)
chmod 600 .env
```

The default [`docker-compose.yml`](../docker-compose.yml):

```yaml
services:
  vault:
    image: ghcr.io/shamal-iroshan/secret-vault:latest
    container_name: secret-vault
    restart: unless-stopped
    env_file: .env
    ports:
      - "127.0.0.1:8080:8080"   # only reachable from this machine (your reverse proxy)
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
```

## 3. Start it

```bash
docker compose up -d
docker compose ps                # STATUS should become "healthy"
curl http://127.0.0.1:8080/healthz   # → ok
```

## 4. Add HTTPS

Pick the option that matches your server.

### Option A: Caddy (simplest, automatic certificates)

```bash
sudo apt install -y caddy
```

`/etc/caddy/Caddyfile`:
```
vault.example.com {
  reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo systemctl reload caddy
```

Open ports 80 and 443 on the server. Caddy gets and renews Let's Encrypt certificates itself.

### Option B: Traefik

The vault joins Traefik's Docker network and isn't published on the host. Replace the `ports:` section with labels:

```yaml
services:
  vault:
    image: ghcr.io/shamal-iroshan/secret-vault:latest
    container_name: secret-vault
    restart: unless-stopped
    env_file: .env
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    networks: [proxy]
    labels:
      - traefik.enable=true
      - traefik.docker.network=proxy
      - traefik.http.routers.vault.rule=Host(`vault.example.com`)
      - traefik.http.routers.vault.entrypoints=websecure
      - traefik.http.routers.vault.tls.certresolver=letsencrypt
      - traefik.http.services.vault.loadbalancer.server.port=8080

networks:
  proxy:
    external: true    # the network your Traefik container is on
```

Adjust `proxy`, `websecure` and `letsencrypt` to the network, entrypoint and certificate resolver names in your Traefik config:
```bash
docker network ls
docker inspect traefik --format '{{json .NetworkSettings.Networks}}'
```

Traefik won't route to the container until its health check reports **healthy**.

### Option C: Cloudflare Tunnel (with or without Traefik)

Cloudflare terminates HTTPS at its edge, and `cloudflared` carries traffic to your server. You don't need to open any ports.

**Tunnel → Traefik → vault:** use the Traefik labels from option B, but with the entrypoint cloudflared connects to (often `web` on port 80). Drop the `tls` labels.

**Tunnel → vault directly:** put `cloudflared` and the vault on the same Docker network and point the tunnel at `http://secret-vault:8080`.

Then add the hostname to the tunnel:

- **Dashboard-managed tunnel:** in **Zero Trust → Networks → Tunnels → your tunnel → Public hostnames → Add**, enter `vault.example.com` and set the service to `http://traefik:80` (or `http://secret-vault:8080`).
- **Config-file tunnel:** add an ingress rule before the catch-all, then create the DNS record:
  ```yaml
  - hostname: vault.example.com
    service: http://traefik:80
  ```
  ```bash
  cloudflared tunnel route dns <tunnel-name> vault.example.com
  ```

**Required Cloudflare settings.** The app uses a strict Content-Security-Policy, so features that inject scripts will break it.
- **Rocket Loader:** **off** (Speed → Optimization)
- **Email Address Obfuscation:** **off** (Security → Settings / Scrape Shield)
- **Always Use HTTPS:** **on** (SSL/TLS → Edge Certificates)

Caching is safe. `index.html` and `env.js` are sent with `no-store`, and the files under `/assets` have unique hashed names.

**Optional, recommended for a single user:** protect the hostname with **Cloudflare Access** (Zero Trust → Access → Applications → Self-hosted), using a policy that allows only your email. Bots never reach the app, and calls to Supabase are unaffected.

### Option D: nginx on the host

```nginx
server {
  listen 443 ssl http2;
  server_name vault.example.com;
  # ssl_certificate / ssl_certificate_key ... (e.g. from certbot)

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

The container already sends the security headers, so don't add a second, conflicting `Content-Security-Policy` in the proxy.

## 5. First login

1. Open `https://vault.example.com` and enter your email.
2. Type the 6-digit code from the email into the sign-in page. Use **Resend code** if it expired or didn't arrive.
3. Create your **encryption key**. Use a long passphrase you won't forget. There's no reset.
4. Go to **Settings → Backup → Export** and store the file somewhere other than Supabase.

## 6. Verify

```bash
curl -sI https://vault.example.com | grep -iE "content-security-policy|x-frame-options|strict-transport"
```

All three headers should be present.

## Updating

```bash
cd ~/vault
docker compose pull
docker compose up -d
docker image prune -f
```

Your data lives in your Supabase database, not in the container, so updates never touch it.

To pin a version instead of `latest`, use a commit SHA or release tag, e.g. `ghcr.io/shamal-iroshan/secret-vault:v1.0.0`.

## Building the image yourself

If you'd rather not use the published image, or you're running a fork:

```bash
git clone https://github.com/shamal-iroshan/secret-vault.git
cd secret-vault
cp .env.example .env && nano .env
docker compose up -d --build
```

If you fork the repository on GitHub, the included workflow (`.github/workflows/docker-publish.yml`) builds and publishes the image to *your* GHCR namespace on every push to `main`.

## Image details

| | |
|---|---|
| Base | `nginxinc/nginx-unprivileged:alpine` |
| User | `101` (non-root) |
| Port | `8080` |
| Health check | `GET /healthz` → `ok` |
| Writable paths | `/tmp`, `/etc/nginx/conf.d` (written by the startup script) |
| Headers | CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP, CORP, HSTS, X-Robots-Tag `noindex` |
