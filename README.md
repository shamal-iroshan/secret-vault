# Secret Vault

A self-hosted, single-user password and secrets vault. Everything is encrypted
**in your browser** before it is saved, so the database only ever stores
ciphertext. You deploy your own copy, connected to your own Firebase project.

- **Passwordless sign-in:** a one-time link is emailed to you.
- **Encryption key to unlock:** it never leaves your browser and is never stored.
- **Logins, secure notes, API keys, servers/SSH keys and bank cards.** Any record can also have custom fields, tags and favorites.
- **Copy to clipboard** with automatic clearing, show/hide secrets, open URLs.
- **Password generator** and a **password health** report (weak, reused or old passwords).
- **Encrypted backups** (export/import), **change encryption key**, **auto-lock**.
- **Minimal light/dark UI** that works on desktop and mobile.
- **One small Docker image** (non-root nginx, strict security headers).

## How it works

```
┌──────────── your browser ────────────┐            ┌──── Firebase (your project) ────┐
│ email link ──► Firebase Auth          │            │ Auth: who you are               │
│ encryption key ──► AES-256-GCM key    │──cipher──► │ Firestore: { iv, data } blobs   │
│ (kept in memory only)                 │◄─cipher─── │ Rules: only your email          │
└───────────────────────────────────────┘            └─────────────────────────────────┘
```

Three independent layers protect your data:

1. **Email sign-in:** only addresses on your allow-list can get a sign-in link.
2. **Firestore security rules:** only your verified email can read or write the vault.
3. **Your encryption key:** without it, the stored data is unreadable, even to someone with full database access.

See [docs/security.md](docs/security.md) for the full design and its limits.

> **There is no password reset for the encryption key.** If you forget it,
> your data cannot be recovered by anyone. Keep encrypted backups.

## Quick start

**You need:** a Google account (for Firebase), a server with Docker, and a domain served over HTTPS.

1. **Set up Firebase:** [docs/firebase-setup.md](docs/firebase-setup.md). This takes about 10 minutes on the free plan.
2. **Create `.env`** with your Firebase values. See [docs/configuration.md](docs/configuration.md).
   ```env
   FIREBASE_API_KEY=...
   FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   FIREBASE_PROJECT_ID=your-project
   FIREBASE_APP_ID=...
   ALLOWED_EMAIL=you@yourdomain.com
   ```
3. **Run it:**
   ```bash
   curl -O https://raw.githubusercontent.com/shamal-iroshan/secret-vault/main/docker-compose.yml
   docker compose up -d
   ```
4. **Put HTTPS in front** with Caddy, Traefik, nginx or a Cloudflare Tunnel. See [docs/deployment.md](docs/deployment.md).
5. **First login:** open your domain, sign in with the emailed link, create your encryption key, then **export a backup**.

To try it without a Firebase account first, follow [docs/development.md](docs/development.md). It runs entirely offline using the Firebase emulators.

## Documentation

| Guide | What's in it |
|---|---|
| [Firebase setup](docs/firebase-setup.md) | Creating the project, email-link auth, Firestore, security rules |
| [Configuration](docs/configuration.md) | Environment variables, allow-list, in-app settings |
| [Deployment](docs/deployment.md) | Docker Compose, Caddy, Traefik, nginx, Cloudflare Tunnel, updates |
| [User guide](docs/user-guide.md) | Records, copying, generator, health, backups, changing your key |
| [Security](docs/security.md) | Encryption design, threat model, hardening checklist |
| [Development](docs/development.md) | Running locally, emulators, tests, project structure, CI |
| [Troubleshooting](docs/troubleshooting.md) | Common errors and fixes |

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS and shadcn/ui, TipTap (notes), Firebase Auth and Cloud Firestore, the WebCrypto API, and nginx in Docker.

## Contributing and security

Issues and pull requests are welcome. Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
