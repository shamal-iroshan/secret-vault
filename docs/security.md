# Security

This page covers what Secret Vault protects against, how, and where its limits are.

## Design summary

| Layer | Mechanism | Protects against |
|---|---|---|
| Sign-in | Firebase email-link auth; the app only sends links to `ALLOWED_EMAIL` | Strangers using the app |
| Authorization | Firestore rules: `request.auth.uid == uid`, `email_verified == true`, email in the allow-list | Other Firebase accounts reading or writing your vault |
| Encryption | Client-side AES-256-GCM with a key derived from your passphrase | Anyone with database access: Google, a leaked admin credential, a misconfigured rule |
| Session | Key held only in memory; auto-lock; clipboard auto-clear | Someone at an unattended device |

The encryption key is **never** sent to any server, stored on disk, or kept in `localStorage`.

## Cryptography

```
key  = PBKDF2-HMAC-SHA256(passphrase, salt[16 random bytes], 600 000 iterations) → AES-256-GCM
blob = AES-256-GCM(key, iv[12 random bytes], JSON(record))
```

- **Implementation:** the browser's built-in **WebCrypto** API. No custom cryptography, and no third-party crypto libraries.
- **One blob per record:** each record is a single encrypted JSON blob with a fresh random IV every time it's saved. Titles, types, tags, URLs and notes are all **inside** the blob. Firestore only sees `{ iv, data }`, a version number and timestamps.
- **Key check:** a known string encrypted with the key. Decrypting it verifies the passphrase without storing anything derived from the key in readable form. AES-GCM authentication means a wrong key fails cleanly instead of producing garbage.
- **Stored parameters:** the KDF parameters (`name`, `hash`, `iterations`) and the salt are stored in `vaults/{uid}`, so the iteration count can be raised in future versions.
- **Change key:** re-encrypts every record with a key derived from a new salt, and replaces the key check in the same atomic Firestore batch.

### What's stored in Firestore

```
vaults/{uid}             kdf, salt, keyCheck, createdAt, updatedAt
vaults/{uid}/items/{id}  encrypted { iv, data }, v, createdAt, updatedAt
```

**Visible to someone with database access:**
- how many records you have
- their approximate sizes
- when they were created or changed

**Not visible to them:** anything else.

## Threat model

**Protected:**
- Someone who obtains a copy of your Firestore data, including Google or an attacker with database credentials.
- Other users of the same Firebase project, and strangers who find your vault's URL.
- Network observers, as long as you serve the app over HTTPS.
- An unattended device after the auto-lock timeout.

**Not protected:**
- **A weak encryption key.** Anyone holding the ciphertext can try to guess your passphrase offline. PBKDF2 slows guessing down, but it can't save a short or common key. Use a long passphrase.
- **A compromised device or browser:** malware, a malicious extension, or someone using your unlocked vault.
- **A compromised server serving modified JavaScript.** Like every web-based encrypted app, you trust the code your server delivers. Keep your server and image source secure.
- **Losing your key.** There's no recovery by design.
- **Denial of service:** deleting your Firebase project or account. Keep backups outside Firebase.

## Web hardening (built into the image)

- **Content-Security-Policy:**
  - scripts only from the same origin
  - network connections only to Firebase Auth and Firestore
  - no frames, objects or base-URI changes
- **Other headers:** `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, a restrictive `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, HSTS, and `X-Robots-Tag: noindex`.
- **No auth iframe:** Firebase Auth is initialised without its popup/redirect helper, so Firebase's auth iframe never loads.
- **Note sanitising:** note HTML is cleaned with a strict allow-list before display. Scripts, event handlers and non-`http(s)` links are removed.
- **Container:**
  - runs as non-root (uid 101)
  - drops all capabilities and sets `no-new-privileges` (in the provided compose file)
  - publishes only on `127.0.0.1` by default

## Hardening checklist

- [ ] Use a long, unique encryption key (four or more random words, or 16+ random characters).
- [ ] Serve the vault only over HTTPS.
- [ ] Keep `ALLOWED_EMAIL` and `firestore.rules` limited to your own address.
- [ ] After your first sign-in, turn off **Enable create (sign-up)** in Firebase Authentication.
- [ ] Restrict the Firebase browser API key to your domain ([firebase-setup.md](firebase-setup.md#7-recommended-hardening-optional)).
- [ ] Turn on two-step verification on the Google account that owns the Firebase project, and on your email account. Whoever controls your inbox can sign in.
- [ ] Consider Cloudflare Access, or another identity-aware proxy, in front of the app.
- [ ] Export encrypted backups regularly and keep them outside Firebase.
- [ ] Lower the auto-lock time and turn on **Lock when hidden** on shared or mobile devices.

## Reporting a vulnerability

See [SECURITY.md](../SECURITY.md).
