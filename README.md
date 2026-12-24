# Secret Vault

A self-hosted, single-user password and secrets vault. Everything is encrypted
**in your browser** before it is saved, so the database only ever stores
ciphertext. You deploy your own copy, connected to your own Supabase project.

- **Passwordless sign-in:** a 6-digit one-time code is emailed to you.
- **Encryption key to unlock:** it never leaves your browser and is never stored.
- **Logins, secure notes, API keys, servers/SSH keys, bank cards and files.** Any record can also have custom fields, file attachments, tags and favorites.
- **Encrypted file storage:** files up to 25 MB, each encrypted with its own key in your browser before upload to a private Supabase Storage bucket.
- **Copy to clipboard** with automatic clearing, show/hide secrets, open URLs.
- **Password generator** and a **password health** report (weak, reused or old passwords).
- **Encrypted backups** (a full `.zip` with files, or items-only `.json`), **change encryption key**, **auto-lock**.
- **Minimal light/dark UI** that works on desktop and mobile.
- **One small Docker image** (non-root nginx, strict security headers).

## How it works

```
┌──────────── your browser ────────────┐            ┌──── Supabase (your project) ────┐
│ email code ──► Supabase Auth          │            │ Auth: who you are               │
│ encryption key ──► AES-256-GCM key    │──cipher──► │ Postgres: { iv, data } blobs    │
│ (kept in memory only)                 │◄─cipher─── │ Storage: encrypted files        │
│ files ──► own random key each         │            │ RLS: only your email            │
└───────────────────────────────────────┘            └─────────────────────────────────┘
```

Three independent layers protect your data:

1. **Email sign-in:** only addresses on your allow-list can get a sign-in code.
2. **Row-level security (RLS):** only your verified email, listed in the database's `allowed_emails` table, can read or write the vault.
3. **Your encryption key:** without it, the stored data is unreadable, even to someone with full database access.

See [docs/security.md](docs/security.md) for the full design and its limits.

> **There is no password reset for the encryption key.** If you forget it,
> your data cannot be recovered by anyone. Keep encrypted backups.

## Quick start

**You need:** a Supabase account (the free plan is enough), a server with Docker, and a domain served over HTTPS.

1. **Set up Supabase:** [docs/supabase-setup.md](docs/supabase-setup.md). This takes about 10 minutes on the free plan.
2. **Create `.env`** with your Supabase values. See [docs/configuration.md](docs/configuration.md).
   ```env
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_ANON_KEY=...
   ALLOWED_EMAIL=you@yourdomain.com
   ```
3. **Run it:**
   ```bash
   curl -O https://raw.githubusercontent.com/shamal-iroshan/secret-vault/main/docker-compose.yml
   docker compose up -d
   ```
4. **Put HTTPS in front** with Caddy, Traefik, nginx or a Cloudflare Tunnel. See [docs/deployment.md](docs/deployment.md).
5. **First login:** open your domain, sign in with the emailed code, create your encryption key, then **export a backup**.

To try it without a Supabase account first, follow [docs/development.md](docs/development.md). It runs entirely on your machine using the Supabase CLI's local stack.

**Upgrading from the Firebase version?** Export an encrypted backup (**Settings → Backup → Export**) from your old deployment, switch to Supabase, create your key, then import the backup.

## Documentation

| Guide | What's in it |
|---|---|
| [Supabase setup](docs/supabase-setup.md) | Creating the project, email OTP auth, database schema, allow-list |
| [Configuration](docs/configuration.md) | Environment variables, allow-list, in-app settings |
| [Deployment](docs/deployment.md) | Docker Compose, Caddy, Traefik, nginx, Cloudflare Tunnel, updates |
| [User guide](docs/user-guide.md) | Records, copying, generator, health, backups, changing your key |
| [Security](docs/security.md) | Encryption design, threat model, hardening checklist |
| [Development](docs/development.md) | Running locally, local Supabase, tests, project structure, CI |
| [Troubleshooting](docs/troubleshooting.md) | Common errors and fixes |

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS and shadcn/ui, TipTap (notes), Supabase (Auth, Postgres with RLS, Realtime), the WebCrypto API, and nginx in Docker.

## Contributing and security

Issues and pull requests are welcome. Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
