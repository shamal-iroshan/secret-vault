# Configuration

## Environment variables (Docker)

The Docker image contains **no configuration**. When the container starts, it reads environment variables and writes them to `/env.js`, which the browser loads before the app. That means:

- One image works for any Firebase project.
- To change a value, edit it and recreate the container. You never need to rebuild.

| Variable | Required | Example | Description |
|---|---|---|---|
| `FIREBASE_API_KEY` | yes | `AIzaSy...` | Web app `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | yes | `my-vault.firebaseapp.com` | Web app `authDomain` |
| `FIREBASE_PROJECT_ID` | yes | `my-vault-1a2b3` | Web app `projectId` |
| `FIREBASE_APP_ID` | no | `1:123:web:abc` | Web app `appId` |
| `ALLOWED_EMAIL` | yes | `you@example.com` | Who may request a sign-in link. Use commas for several addresses. Keep in sync with `firestore.rules`. |
| `USE_EMULATORS` | no | `true` | Connect to local Firebase emulators. For testing only. |
| `EMULATOR_HOST` | no | `localhost` | Emulator host **as seen from the browser** |

### `.env` file

Copy [`.env.example`](../.env.example) to `.env` next to your `docker-compose.yml`:

```env
FIREBASE_API_KEY=AIzaSy...
FIREBASE_AUTH_DOMAIN=my-vault.firebaseapp.com
FIREBASE_PROJECT_ID=my-vault-1a2b3
FIREBASE_APP_ID=1:1234567890:web:abc123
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

### Why `ALLOWED_EMAIL` *and* the Firestore rules?

| Where | Purpose |
|---|---|
| `ALLOWED_EMAIL` (app) | Convenience. The app won't send sign-in links to other addresses and shows "Access denied" to other accounts. It runs in the browser, so it can be bypassed. |
| `firestore.rules` (server) | The real security boundary. Firebase enforces it whatever the browser does. |

Always keep both lists the same.

## Local development variables

`npm run dev` doesn't use `.env`. Vite reads `VITE_`-prefixed variables from `.env.local` instead:

```bash
cp .env.local.example .env.local
```

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_APP_ID=...
VITE_ALLOWED_EMAIL=you@example.com
```

`npm run dev:local` (emulator mode) sets everything for you. See [development.md](development.md).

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
