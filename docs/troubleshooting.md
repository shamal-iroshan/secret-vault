# Troubleshooting

Start with the container logs and the browser console (DevTools → Console):

```bash
docker logs secret-vault
docker exec secret-vault cat /tmp/vault/env.js
```

## Sign-in

| Symptom | Cause | Fix |
|---|---|---|
| **"Not configured: Missing environment variables …"** | `FIREBASE_*` values are missing | Fill in `.env`, then run `docker compose up -d` |
| **"This domain is not in Firebase Authentication's authorized domains."** | Your domain isn't authorized | Firebase → Authentication → Settings → Authorized domains → add it |
| **"Email-link sign-in is not enabled …"** | The provider is off | Authentication → Sign-in method → Email/Password → turn on **Email link** |
| **"Check your inbox", but no email arrives** | The address isn't in `ALLOWED_EMAIL` (the app doesn't reveal this), or the email went to spam | Check `ALLOWED_EMAIL` and the spam folder. The sender is `noreply@<project>.firebaseapp.com`. |
| **"That link didn't work"** | The link expired or was already used | Request a new link and use the newest email |
| **Asked to "Confirm your email"** | The link was opened in a different browser or device | Enter the same email. This is expected. |
| **"Too many attempts"** | Firebase rate limit | Wait a few minutes |

## After signing in

| Symptom | Cause | Fix |
|---|---|---|
| **"Access denied … (Firestore rules denied access)"** | Your email isn't in the **deployed** `firestore.rules`, or the rules were never published | Edit `allowedEmails()` (lowercase) and redeploy. See [firebase-setup.md](firebase-setup.md#6-deploy-the-security-rules). |
| **"Access denied: … can't use this vault"** | The signed-in email isn't in `ALLOWED_EMAIL` | Fix `ALLOWED_EMAIL` and recreate the container |
| **"Could not reach the database"** | Firestore isn't created, or there's a network issue | Create the Firestore database. Also check the browser console for CSP or network errors. |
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
| Emulator login says "Access denied" | Sign in with the email in `firestore.rules`, or set `VITE_ALLOWED_EMAIL` and update the rules |
| Can't find the emulator sign-in link | Open http://localhost:4000 → Authentication, or check `docker compose -f docker-compose.dev.yml logs emulators` |
| Port 8080 or 5173 is already in use | Stop the other process, or change the port mapping in the compose file |
