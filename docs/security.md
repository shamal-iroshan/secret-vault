# Security

This page covers what Secret Vault protects against, how, and where its limits are.

## Design summary

| Layer | Mechanism | Protects against |
|---|---|---|
| Sign-in | Supabase email OTP (6-digit code); the app only sends codes to `ALLOWED_EMAIL` | Strangers using the app |
| Authorization | Postgres row-level security: `user_id = auth.uid()`, confirmed email, email in the `allowed_emails` table | Other Supabase accounts reading or writing your vault |
| Encryption | Client-side AES-256-GCM with a key derived from your passphrase | Anyone with database access: Supabase, a leaked `service_role` key, a misconfigured policy |
| Session | Key held only in memory; auto-lock; clipboard auto-clear | Someone at an unattended device |

The encryption key is **never** sent to any server, stored on disk, or kept in `localStorage`.

## Cryptography

```
key  = PBKDF2-HMAC-SHA256(passphrase, salt[16 random bytes], 600 000 iterations) → AES-256-GCM
blob = AES-256-GCM(key, iv[12 random bytes], JSON(record))
```

- **Implementation:** the browser's built-in **WebCrypto** API. No custom cryptography, and no third-party crypto libraries.
- **One blob per record:** each record is a single encrypted JSON blob with a fresh random IV every time it's saved. Titles, types, tags, URLs and notes are all **inside** the blob. The database only sees `{ iv, data }`, a version number and timestamps.
- **Key check:** a known string encrypted with the key. Decrypting it verifies the passphrase without storing anything derived from the key in readable form. AES-GCM authentication means a wrong key fails cleanly instead of producing garbage.
- **Stored parameters:** the KDF parameters (`name`, `hash`, `iterations`) and the salt are stored in your row of the `vaults` table, so the iteration count can be raised in future versions.
- **Change key:** re-encrypts every record with a key derived from a new salt, and replaces the key check in one database transaction (the `rekey_vault` Postgres function). RLS still applies inside it.

### Files

```
fileKey = 256 random bits (one per file)
object  = 0x01 ‖ iv[12 random bytes] ‖ AES-256-GCM(fileKey, iv, file bytes, aad = attachment id)
```

- Each file is encrypted in the browser with its **own random key**. That key, the file's name, type and size are stored only **inside the record's encrypted blob**, so the vault key protects them.
- The encrypted file goes to a **private** Supabase Storage bucket, `vault-files`, at `<user id>/<random UUID>`, always as `application/octet-stream`. The server never sees the file name or type.
- The attachment id is authenticated as additional data, so swapping one stored file for another makes decryption fail.
- Changing the vault key re-encrypts the records, which carry the file keys, so files don't need to be re-encrypted.
- Storage RLS lets only the vault owner (same checks as the tables) read, upload or delete objects, and only in their own folder. Objects can't be modified, only replaced by new ones.
- Full backups (`.zip`) contain the encrypted objects exactly as stored, next to the encrypted `backup.json`.

### What's stored in the database

```
vaults       user_id, kdf, salt, key_check, created_at, updated_at
vault_items  id, user_id, encrypted { iv, data }, v, created_at, updated_at
```

Check constraints reject any payload that isn't exactly `{ iv, data }`, and clients can only write the `kdf`, `salt`, `key_check`, `encrypted` and `v` columns. The schema and policies are in [`supabase/migrations/`](../supabase/migrations/).

**Visible to someone with database access:**
- how many records you have
- their approximate sizes
- when they were created or changed
- how many files you store, their approximate sizes and upload times (but not which record each belongs to)

**Not visible to them:** anything else.

## Threat model

**Protected:**
- Someone who obtains a copy of your database, including Supabase or an attacker with database credentials.
- Other users of the same Supabase project, and strangers who find your vault's URL.
- Network observers, as long as you serve the app over HTTPS.
- An unattended device after the auto-lock timeout.

**Not protected:**
- **A weak encryption key.** Anyone holding the ciphertext can try to guess your passphrase offline. PBKDF2 slows guessing down, but it can't save a short or common key. Use a long passphrase.
- **A compromised device or browser:** malware, a malicious extension, or someone using your unlocked vault.
- **A compromised server serving modified JavaScript.** Like every web-based encrypted app, you trust the code your server delivers. Keep your server and image source secure.
- **Losing your key.** There's no recovery by design.
- **Denial of service:** deleting or pausing your Supabase project or account. Keep backups outside Supabase.

## Web hardening (built into the image)

- **Content-Security-Policy:**
  - scripts only from the same origin
  - network connections only to your `SUPABASE_URL` (HTTPS for Auth/REST/Storage, WSS for Realtime)
  - images only from the app itself, `data:` URLs, and `blob:` URLs (used to preview decrypted images in memory)
  - no frames, objects or base-URI changes
- **Other headers:** `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, a restrictive `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, HSTS, and `X-Robots-Tag: noindex`.
- **No auth redirects:** sign-in uses typed one-time codes, so no tokens ever appear in URLs and no auth iframe or popup is used.
- **Note sanitising:** note HTML is cleaned with a strict allow-list before display. Scripts, event handlers and non-`http(s)` links are removed.
- **Container:**
  - runs as non-root (uid 101)
  - drops all capabilities and sets `no-new-privileges` (in the provided compose file)
  - publishes only on `127.0.0.1` by default

## Hardening checklist

- [ ] Use a long, unique encryption key (four or more random words, or 16+ random characters).
- [ ] Serve the vault only over HTTPS.
- [ ] Keep `ALLOWED_EMAIL` and the `allowed_emails` table limited to your own address.
- [ ] After your first sign-in, turn off **Allow new users to sign up** in Supabase Auth ([supabase-setup.md](supabase-setup.md#7-recommended-hardening)).
- [ ] Only ever give the app the **anon** key. Never put the `service_role` key in `.env` or anywhere the browser can see it.
- [ ] Turn on two-step verification on the Supabase account that owns the project, and on your email account. Whoever controls your inbox can sign in.
- [ ] Consider Cloudflare Access, or another identity-aware proxy, in front of the app.
- [ ] Export encrypted backups regularly and keep them outside Supabase.
- [ ] Lower the auto-lock time and turn on **Lock when hidden** on shared or mobile devices.

## Reporting a vulnerability

See [SECURITY.md](../SECURITY.md).
