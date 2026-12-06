# Development

## Requirements

- **Node.js 22+**
- **Docker:** runs the Firebase emulators, so you don't need Java. If you'd rather run the emulators natively, install **Java 21** and use `npm run emulators`.

```bash
git clone https://github.com/shamal-iroshan/secret-vault.git
cd secret-vault
npm install
```

## Run fully offline (Firebase emulators)

No Firebase account is needed. Everything runs on your machine.

```bash
npm run emulators:docker   # terminal 1: Auth + Firestore emulators
npm run dev:local          # terminal 2: app at http://localhost:5173
```

1. Sign in with the email listed in `firestore.rules` (`example@email.com` by default). To use another address, run `VITE_ALLOWED_EMAIL=... npm run dev:local` and add the address to the rules.
2. No real email is sent. Open the **Emulator UI** at http://localhost:4000, go to **Authentication**, and copy the sign-in link. The link is also printed in the emulator logs.
3. Create an encryption key and use the app normally.

Emulator data is lost when the container stops.

### Test the production Docker image locally

```bash
npm run docker:local       # emulators + production image at http://localhost:8080
```

## Run against a real Firebase project

```bash
cp .env.local.example .env.local   # fill in VITE_* values
npm run dev                        # http://localhost:5173
```

`localhost` is an authorized domain by default, so the real sign-in emails work.

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Vite dev server using `.env.local` |
| `npm run dev:local` | Vite dev server wired to the emulators |
| `npm run emulators:docker` | Start the Firebase emulators in Docker |
| `npm run emulators` | Start the emulators natively (needs Java 21) |
| `npm run docker:local` | Emulators plus the production image |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:rules` | Firestore rules tests (needs the emulators running) |

## Tests

- **Unit tests** (`src/**/*.test.ts`) cover:
  - encryption round-trips and wrong-key rejection
  - the password generator (lengths, character sets, uniform distribution)
  - strength estimation and the health report
  - backup export and import
  - the HTML sanitiser
- **Rules tests** (`tests/firestore.rules.test.ts`) run against the Firestore emulator and check that:
  - the owner can read and write
  - strangers, unauthenticated users and unverified emails are denied
  - non-ciphertext payloads are rejected

  These tests use their own project ID (`demo-rules-test`), so they never affect your dev emulator's data or rules.

## Project structure

```
src/
  App.tsx                    auth state machine: sign in → (create key | unlock) → vault
  main.tsx                   providers (theme, tooltips, toasts)
  lib/
    config.ts                runtime config (window.__APP_CONFIG__ → VITE_* fallback)
    firebase.ts              Firebase init (+ emulator wiring)
    crypto.ts                PBKDF2 / AES-GCM helpers, key check
    backup.ts                encrypted backup format
    generator.ts             password generator + strength estimate
    health.ts                weak / reused / old analysis
    clipboard.ts             copy with auto-clear
    settings.ts              per-device preferences
    sanitize.ts              note HTML allow-list sanitiser
  types/vault.ts             data model
  features/
    auth/                    email-link sign-in
    vault/                   key setup, unlock, VaultProvider (in-memory key + live items), Firestore API
    items/                   record-type schema, list, detail, form, copy/reveal
    generator/ health/ settings/ shell/
  components/                theme, inputs, note editor/viewer, shadcn/ui primitives
docker/                      nginx template, startup config script, emulator image
firestore.rules              security rules
tests/                       rules tests
```

### Adding a record type

Record types are defined by a schema in `src/features/items/recordTypes.ts`. The form, detail view, list subtitle and search all read from it.

1. Add the type to `ItemType` and `ITEM_TYPES` in `src/types/vault.ts`.
2. Add a definition to `RECORD_TYPES`: label, icon, fields and subtitle.
3. If the type has a password that should appear in health checks, add it to `PASSWORD_FIELD`.

## CI

`.github/workflows/docker-publish.yml` runs on every push and pull request:

1. Lint, unit tests, rules tests (in the emulator, with Java 21) and the build.
2. On pushes to `main` and `v*` tags only: build and push the image to `ghcr.io/<owner>/secret-vault`. Tags are `latest`, the commit SHA, and the git tag.

### Releasing

```bash
git tag v1.0.0 && git push origin v1.0.0
```

New GHCR packages are private by default. To let people pull the image without logging in, go to the package's **Package settings** on GitHub and set its visibility to **Public**.
