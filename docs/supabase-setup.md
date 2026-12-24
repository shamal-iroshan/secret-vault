# Supabase setup

Secret Vault uses Supabase for three things:

- **Auth:** passwordless sign-in with a one-time code sent by email (email OTP).
- **Postgres:** stores the encrypted records. Row-level security (RLS) makes sure only your email can reach them.
- **Realtime:** keeps open tabs and devices in sync.

Everything here fits in the free plan. Allow about 10 minutes.

You'll end up with two values for your `.env` file, a migrated database, and your email on the allow-list.

---

## 1. Create a project

1. Open the [Supabase dashboard](https://supabase.com/dashboard) and click **New project**.
2. Pick a name, e.g. `my-vault`, a strong database password (you won't need it for the app), and a **region** close to you or your server.
3. Wait for the project to finish provisioning.

## 2. Copy the API URL and key

Go to **Project Settings → API** (on newer dashboards, **API Keys** and **Data API**) and copy:

| Dashboard value | Environment variable |
|---|---|
| Project URL, e.g. `https://abcdefgh.supabase.co` | `SUPABASE_URL` |
| `anon` `public` key (or the **Publishable key**, `sb_publishable_…`) | `SUPABASE_ANON_KEY` |

> These values are **not secrets**. They are sent to the browser. Your data is
> protected by RLS (step 3) and your encryption key, not by hiding this config.
>
> **Never** use the `service_role` / secret key. It bypasses RLS entirely.

## 3. Create the database schema

The migrations in [`supabase/migrations/`](../supabase/migrations/) create the `vaults` and `vault_items` tables, the RLS policies, the `allowed_emails` table, the `rekey_vault` function, Realtime on `vault_items`, and the private `vault-files` Storage bucket (with its policies) for encrypted file attachments. Apply them in **either** of these ways:

- **Supabase CLI** (needs Node.js):
  ```bash
  npx supabase login
  npx supabase link --project-ref <your-project-ref>   # the "abcdefgh" in your URL
  npx supabase db push
  ```
- **Dashboard:** open **SQL Editor**, paste the contents of each migration file in order (oldest first), and click **Run** for each.

> **Upgrading an existing vault?** Apply the newer migration
> [`20261224000000_vault_files.sql`](../supabase/migrations/20261224000000_vault_files.sql)
> the same way (`npx supabase db push`, or paste it into the SQL Editor). Until
> it's applied, everything else works, but attaching files fails.

## 4. Email templates (OTP code)

By default Supabase emails a sign-in *link*. The vault expects a typed *code*, so the templates must contain `{{ .Token }}`.

> **Custom SMTP is required.** Hosted Supabase only lets you edit templates once
> you've set up your own SMTP server ("Set up custom SMTP to edit templates").
> Do that first under **Authentication → Emails → SMTP Settings**. Two free options:
>
> | Provider | Host / port | Username | Password | Sender email |
> |---|---|---|---|---|
> | **Gmail** (needs 2-Step Verification) | `smtp.gmail.com` / `465` | your Gmail address | a 16-character [app password](https://myaccount.google.com/apppasswords) | your Gmail address |
> | **Resend** | `smtp.resend.com` / `465` | `resend` | a Resend API key | `onboarding@resend.dev` (delivers only to your Resend account's email), or an address on a domain you verified in Resend |

1. Go to **Authentication → Emails** (older dashboards: **Authentication → Email Templates**).
2. Edit **both** of these templates. New users get the first one on their very first sign-in, and returning users get the second:
   - **Confirm signup**
   - **Magic Link**
3. Replace the body of each with something like this (or paste [`supabase/templates/otp.html`](../supabase/templates/otp.html)):

   ```html
   <h2>Your sign-in code</h2>
   <p>Enter this code in the vault to sign in:</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:6px;font-family:monospace">{{ .Token }}</p>
   <p>If you didn't request it, ignore this email.</p>
   ```

   Remove `{{ .ConfirmationURL }}` so there's no link to click.
4. Under **Authentication → Sign In / Providers → Email**, make sure **Email** is enabled. Set **Email OTP Length** to `6` (the app expects 6 digits) and pick an **Email OTP Expiration**, e.g. `600` seconds.

## 5. URL configuration

OTP sign-in doesn't redirect anywhere, but Supabase still wants a site URL.

1. Go to **Authentication → URL Configuration**.
2. Set **Site URL** to the address you'll serve the vault from, e.g. `https://vault.example.com`.

## 6. Allow your email

The RLS policies only let through signed-in users whose **confirmed** email is in `public.allowed_emails`. Add yours in **SQL Editor**, in **lowercase**:

```sql
insert into public.allowed_emails (email) values ('you@yourdomain.com');
```

Add more rows for more addresses. This list must match the `ALLOWED_EMAIL` environment variable. The app checks `ALLOWED_EMAIL` only to show friendly messages; the database enforces the real rule.

Clients can't read or change `allowed_emails`. Only the SQL editor or the service role can.

## 7. Recommended hardening

These steps aren't required, but they're worth doing.

- **Block new sign-ups.** Your anon key is public, so anyone could call Supabase directly and create an account in your project. They still can't read anything, because RLS blocks them, but it adds junk users and uses your email quota.
  1. Sign in to the vault once, so your own account exists.
  2. Then go to **Authentication → Sign In / Providers** and turn off **Allow new users to sign up**. Existing users can still sign in with a code.
- **Use your own SMTP server.** Supabase's built-in mailer is heavily rate-limited and meant for testing. Under **Authentication → Emails → SMTP Settings**, add a provider (Resend, Postmark, SES, …). Sign-in codes then also come from your own domain.
- **Tighten rate limits** under **Authentication → Rate Limits** (emails sent and OTP verifications per hour).
- **Free plan pausing:** free projects pause after a week without activity (your data is kept). The repo includes a keep-alive job that pings the database every 2 days:
  1. Apply the `keep_alive` migration (`npx supabase db push`, or paste [`supabase/migrations/20261209000000_keep_alive.sql`](../supabase/migrations/20261209000000_keep_alive.sql) into the SQL Editor).
  2. In GitHub, go to **Settings → Secrets and variables → Actions** and add the `SUPABASE_URL` and `SUPABASE_ANON_KEY` repository secrets.
  3. Open **Actions → Supabase keep-alive → Run workflow** once to check that it works.

  GitHub disables scheduled workflows after 60 days without commits in public repos. If that happens, re-enable it from the Actions tab. You can also run [`scripts/keep-alive.sh`](../scripts/keep-alive.sh) from any machine's cron instead.

## Checklist

- [ ] Project created, and the URL + anon/publishable key copied
- [ ] Migration applied (tables, policies, `rekey_vault`, Realtime)
- [ ] **Confirm signup** and **Magic Link** templates show `{{ .Token }}`
- [ ] Email OTP length is 6
- [ ] Site URL set
- [ ] Your email inserted into `public.allowed_emails`

Next: [Configuration](configuration.md) → [Deployment](deployment.md).
