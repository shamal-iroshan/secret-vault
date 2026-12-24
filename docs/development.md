# Development

## Requirements

- **Node.js 22+**
- **Docker:** runs the local Supabase stack (Postgres, Auth, Realtime, Studio and a mail catcher) through the Supabase CLI. The npm scripts fetch the CLI with `npx`, so there's nothing else to install.

```bash
git clone https://github.com/shamal-iroshan/secret-vault.git
cd secret-vault
npm install
```

## Run locally (Supabase CLI)

No Supabase account is needed. Everything runs on your machine.

```bash
npm run supabase:start             # API http://127.0.0.1:54321, Studio http://localhost:54323
npx supabase status                # prints the local anon key
cp .env.local.example .env.local   # paste the anon key into VITE_SUPABASE_ANON_KEY
npm run dev                        # app at http://localhost:5173
```

`supabase start` applies `supabase/migrations/` and then `supabase/seed.sql`, which allows `example@email.com`.

1. Sign in with `example@email.com`. To use another address, set `VITE_ALLOWED_EMAIL` in `.env.local` and add the address to `public.allowed_emails` (in Studio's SQL editor, or in `seed.sql` followed by `npm run supabase:reset`).
2. No real email is sent. Open the local mail catcher at http://localhost:54324 and copy the 6-digit code into the sign-in page.
3. Create an encryption key and use the app normally.

Local data survives `npm run supabase:stop`. `npm run supabase:reset` wipes it, reapplies the migrations and reruns the seed.

### Test the production Docker image locally

```bash
docker build -t secret-vault .
docker run --rm -p 8080:8080 \
  -e SUPABASE_URL=http://127.0.0.1:54321 \
  -e SUPABASE_ANON_KEY=<local anon key> \
  -e ALLOWED_EMAIL=example@email.com \
  secret-vault                     # http://localhost:8080
```

## Run against a hosted Supabase project

```bash
cp .env.local.example .env.local   # fill in VITE_* values from Project Settings → API
npm run dev                        # http://localhost:5173
```

Sign-in uses typed codes, not links, so no redirect URL setup is needed for `localhost`.

## Scripts

| Script | Description |
|---|---|
| `npm run dev` | Vite dev server using `.env.local` |
| `npm run supabase:start` | Start the local Supabase stack (needs Docker) |
| `npm run supabase:stop` | Stop it (data is kept) |
| `npm run supabase:reset` | Wipe local data, reapply migrations and `seed.sql` |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:db` | Database RLS tests (pgTAP; needs the local stack running) |

## Tests

- **Unit tests** (`src/**/*.test.ts`) cover:
  - encryption round-trips and wrong-key rejection
  - the password generator (lengths, character sets, uniform distribution)
  - strength estimation and the health report
  - backup export and import
  - the HTML sanitiser
- **Database tests** (`supabase/tests/*.test.sql`, pgTAP) run against the local Postgres and check that:
  - the owner can read and write, and can't delete the vault row
  - strangers and unconfirmed emails are denied
  - non-ciphertext payloads are rejected
  - `rekey_vault` is atomic: a failed re-key leaves the vault untouched

  Each test runs inside a transaction that is rolled back, so it never affects your local data.

## Project structure

```
src/
  App.tsx                    auth state machine: sign in → (create key | unlock) → vault
  main.tsx                   providers (theme, tooltips, toasts)
  lib/
    config.ts                runtime config (window.__APP_CONFIG__ → VITE_* fallback)
    supabase.ts              Supabase client
    crypto.ts                PBKDF2 / AES-GCM helpers, key check
    backup.ts                encrypted backup format
    generator.ts             password generator + strength estimate
    health.ts                weak / reused / old analysis
    clipboard.ts             copy with auto-clear
    settings.ts              per-device preferences
    sanitize.ts              note HTML allow-list sanitiser
  types/vault.ts             data model
  features/
    auth/                    email OTP sign-in (emailOtp.ts, SignInPage.tsx)
    vault/                   key setup, unlock, VaultProvider (in-memory key + live items), Supabase data API
    items/                   record-type schema, list, detail, form, copy/reveal
    generator/ health/ settings/ shell/
  components/                theme, inputs, note editor/viewer, shadcn/ui primitives
docker/                      nginx template, startup config script
supabase/
  config.toml                local stack config (OTP length/expiry, email templates)
  migrations/                schema, RLS policies, allowed_emails, rekey_vault, vault-files bucket
  tests/                     pgTAP RLS tests
  templates/otp.html         email template showing the {{ .Token }} code
  seed.sql                   local allow-list
```

### Adding a record type

Record types are defined by a schema in `src/features/items/recordTypes.ts`. The form, detail view, list subtitle and search all read from it.

1. Add the type to `ItemType` and `ITEM_TYPES` in `src/types/vault.ts`.
2. Add a definition to `RECORD_TYPES`: label, icon, fields and subtitle.
3. If the type has a password that should appear in health checks, add it to `PASSWORD_FIELD`.

## CI

`.github/workflows/docker-publish.yml` runs on every push and pull request:

1. Lint, unit tests, database RLS tests (`supabase db start` + `supabase test db`) and the build.
2. On pushes to `main` and `v*` tags only: build and push the image to `ghcr.io/<owner>/secret-vault`. Tags are `latest`, the commit SHA, and the git tag.

### Releasing

```bash
git tag v1.0.0 && git push origin v1.0.0
```

New GHCR packages are private by default. To let people pull the image without logging in, go to the package's **Package settings** on GitHub and set its visibility to **Public**.
