# Configuration

## Environment variables (Docker)

The Docker image contains **no configuration**. When the container starts, it reads environment variables and writes them to `/env.js`, which the browser loads before the app. That means:

- One image works for any Supabase project.
- To change a value, edit it and recreate the container. You never need to rebuild.

| Variable | Required | Example | Description |
|---|---|---|---|
| `SUPABASE_URL` | yes | `https://abcd1234.supabase.co` | Project URL (**Project Settings → API**). Also added to the CSP `connect-src`, with its `wss://` equivalent for Realtime. |
| `SUPABASE_ANON_KEY` | yes | `eyJhbGciOi...` | The public **anon** key. **Never** use the `service_role` key: it bypasses row-level security. |
| `ALLOWED_EMAIL` | yes | `you@example.com` | Who may request a sign-in code. Use commas for several addresses. Keep in sync with the `public.allowed_emails` table. |

### `.env` file

Copy [`.env.example`](../.env.example) to `.env` next to your `docker-compose.yml`:

```env
SUPABASE_URL=https://abcd1234.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...
ALLOWED_EMAIL=you@example.com
```

```bash
chmod 600 .env
docker compose up -d
```

**Changing a value:** edit `.env`, then run `docker compose up -d`. This recreates the container. Note that `docker compose restart` does **not** reload `.env`.

**Checking what the container is serving:**
```bash
docker exec secret-vault cat /tmp/vault/env.js
docker logs secret-vault    # lists any missing variables at startup
```

### Why `ALLOWED_EMAIL` *and* the `allowed_emails` table?

| Where | Purpose |
|---|---|
| `ALLOWED_EMAIL` (app) | Convenience. The app won't send sign-in codes to other addresses and shows "Access denied" to other accounts. It runs in the browser, so it can be bypassed. |
| `public.allowed_emails` (database) | The real security boundary. Postgres row-level security enforces it whatever the browser does. Add addresses (lowercase) in the SQL editor; see [supabase-setup.md](supabase-setup.md#6-allow-your-email). |

Always keep both lists the same.

## Local development variables

`npm run dev` doesn't use `.env`. Vite reads `VITE_`-prefixed variables from `.env.local` instead:

```bash
cp .env.local.example .env.local
```

```env
VITE_SUPABASE_URL=https://abcd1234.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_ALLOWED_EMAIL=you@example.com
```

For the local Supabase stack, use `VITE_SUPABASE_URL=http://127.0.0.1:54321` and the anon key printed by `npx supabase status`. See [development.md](development.md).

## In-app settings

These live under **Settings (⚙)** and are stored per device in the browser's `localStorage`. They aren't synced and aren't sensitive.

| Setting | Default | Options |
|---|---|---|
| Theme | System | Light, dark, system |
| Auto-lock | 5 minutes | 1, 5, 15, 30 or 60 minutes, or never |
| Lock when hidden | Off | Lock as soon as the tab is hidden or the window is minimised |
| Clear clipboard | 30 seconds | 15 s, 30 s, 1 min, 2 min, or never |
| Generator options | 20 characters, all sets, avoid look-alikes | Remembered from the last use |

## Encryption parameters

New vaults use **PBKDF2-SHA256 with 600,000 iterations** to derive an AES-256-GCM key. The parameters are stored with the vault, so future versions can raise them without breaking existing vaults. Nothing here needs configuring.
