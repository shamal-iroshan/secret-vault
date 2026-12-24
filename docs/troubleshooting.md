# Troubleshooting

Start with the container logs and the browser console (DevTools → Console):

```bash
docker logs secret-vault
docker exec secret-vault cat /tmp/vault/env.js
```

## Sign-in

| Symptom | Cause | Fix |
|---|---|---|
| **"Not configured: Missing environment variables …"** | `SUPABASE_URL` or `SUPABASE_ANON_KEY` is missing | Fill in `.env`, then run `docker compose up -d` |
| **"Email sign-in is not enabled …"** | The Email provider is off, or sign-ups are disabled before your account exists | Supabase → Authentication → Sign In / Providers → turn on **Email**. If you disabled sign-ups, create your user first (Authentication → Users → Add user). |
| **"Check your inbox", but no email arrives** | The address isn't in `ALLOWED_EMAIL` (the app doesn't reveal this), the email went to spam, or Supabase's built-in mailer hit its hourly limit | Check `ALLOWED_EMAIL` and the spam folder. The default sender is Supabase's shared mailer, which is heavily rate-limited; set up custom SMTP (Authentication → Emails → SMTP Settings). |
| **The email contains a link, not a code** | The email template doesn't include `{{ .Token }}` | Edit both the **Magic Link** and **Confirm signup** templates. See [supabase-setup.md](supabase-setup.md#4-email-templates-otp-code). |
| **"That code is wrong or has expired"** | Typo, an older code, or it expired | Click **Resend code** and use the newest email. Only the latest code works. |
| **"Too many attempts"** | Supabase Auth rate limit (emails or verify attempts) | Wait a few minutes. Limits are under Authentication → Rate Limits. |

## After signing in

| Symptom | Cause | Fix |
|---|---|---|
| **"… not allowed to access the vault (its email is not in the database's allowed_emails table)"** | Your email isn't in `public.allowed_emails`, or the migration was never run | Insert your email in **lowercase** in the SQL editor. See [supabase-setup.md](supabase-setup.md#6-allow-your-email). |
| **"Access denied: … can't use this vault"** | The signed-in email isn't in `ALLOWED_EMAIL` | Fix `ALLOWED_EMAIL` and recreate the container |
| **"Could not reach the database"** | The migration wasn't applied, the project is paused, or there's a network issue | Run the migration SQL. Free-tier projects pause after a period of inactivity; restore it from the Supabase dashboard. Also check the browser console for CSP or network errors. |
| **"Could not save … file storage is set up"** when attaching files, or downloads fail | The `vault_files` migration wasn't applied, so the `vault-files` bucket or its policies are missing | Apply [`supabase/migrations/20261224000000_vault_files.sql`](../supabase/migrations/20261224000000_vault_files.sql). See [supabase-setup.md](supabase-setup.md#3-create-the-database-schema). |
| **"This file isn't in storage"** | The item came from an items-only (`.json`) backup, or the file was deleted from Storage | Import a full (`.zip`) backup that includes the file. |
| **"File is larger than 25 MB"** | Each file can be at most 25 MB | Split or compress the file before attaching it. |
| **Changes don't show up in another open tab or device** | `vault_items` isn't in the `supabase_realtime` publication, or Realtime is blocked | Run `alter publication supabase_realtime add table public.vault_items;` and check the console for blocked `wss://` connections. Reloading always shows the latest data. |
| **"Wrong encryption key."** | Wrong passphrase. Keys are case-sensitive. | There's no reset. If you changed the key recently, try the new one. |
| **An item shows as "Unreadable item"** | The record couldn't be decrypted (corruption, or written with a different key) | Restore it from a backup, then delete the unreadable item |

## Deployment

| Symptom | Cause | Fix |
|---|---|---|
| Blank page, CSP errors in the console mentioning `rocket-loader` or `email-decode` | Cloudflare is injecting scripts | Turn off Rocket Loader and Email Address Obfuscation for the hostname |
| `crypto.subtle is undefined` or copy doesn't work | The page isn't served over HTTPS | Serve over HTTPS, or use `localhost` for testing |
| Traefik returns 404 | The router isn't picked up | Check the network name, the entrypoint name, and that the container is **healthy** (`docker compose ps`). Then check `docker logs traefik`. |
| Cloudflare 502 / 1033 | The tunnel can't reach the service | Check the tunnel's service URL (`http://traefik:80` or `http://secret-vault:8080`) and that the containers share a network |
| `pull access denied` for the image | The image (or your fork's image) is private | `docker login ghcr.io` with a token that has `read:packages`, or make the package public |
| `.env` changes have no effect | `docker compose restart` doesn't reload `env_file` | Run `docker compose up -d` |

## Local development

| Symptom | Fix |
|---|---|
| `npm run dev` shows "Not configured" | Create `.env.local` with `VITE_*` variables. Vite doesn't read the Docker `.env`. |
| Local login says "Access denied" | Sign in with `example@email.com` (from `supabase/seed.sql`), or set `VITE_ALLOWED_EMAIL` and add the address to `allowed_emails` |
| Can't find the local sign-in code | Open the mail catcher at http://localhost:54324 |
| `supabase start` fails | Make sure Docker is running. Run `npx supabase stop` and try again. |
| Port 8080, 5173 or 54321–54324 is already in use | Stop the other process, or change the ports in `supabase/config.toml` or the compose file |
