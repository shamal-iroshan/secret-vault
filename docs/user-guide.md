# User guide

## Signing in and unlocking

Opening the vault takes two steps:

1. **Sign in:** enter your email, then type the 6-digit code from the email you receive.
   - The code works once and expires after a while (10 minutes by default). Only the newest code works.
   - Didn't get it, or it expired? Click **Resend code**. Typed the wrong address? Click **Use a different email**.
   - Each device stays signed in until you sign out.
2. **Unlock:** enter your encryption key.
   - The key is needed **every** time the vault unlocks: after a reload, after auto-lock, and on every device.

The first time you sign in, you create the encryption key instead of entering it. It must be at least 12 characters. A long passphrase of several random words works well.

> **The encryption key cannot be reset or recovered.** Write it down
> somewhere safe, and keep a backup file (see below).

## Record types

| Type | Fields |
|---|---|
| **Login** | Website, username/email, password |
| **Secure note** | Rich-text note (headings, lists, code, quotes) |
| **API key** | Service, environment, key/client ID, secret/token |
| **Server** | Host, port, username, password, private key |
| **Card** | Cardholder, number, expiry, CVV, PIN |

Every record can also have:
- **Notes:** rich text.
- **Custom fields:** any label and value. Click the lock icon to mark a field as secret, which hides it like a password.
- **Tags:** type a tag and press Enter. Tags appear in the sidebar as filters.
- **Favorite:** the star icon.

## Everyday use

- **Copy:** every field has a copy button. Secret values are wiped from the clipboard after 30 seconds by default (see Settings).
- **Reveal:** the eye icon shows a hidden value. Values are hidden again when you open another item.
- **Open website:** login records have an open-link button.
- **Search:** press `/`, or click the search box.
  - Search covers titles, usernames, websites, tags, non-secret fields and notes.
  - Secret values (passwords, tokens, card numbers) are never searched.
- **Filter:** use the sidebar to show all items, favorites, a single type, a tag, or password health.

### Keyboard shortcuts

| Key | Action |
|---|---|
| `/` | Focus search |
| `Esc` (in search) | Clear search |
| `N` | New item |
| `L` | Lock the vault |
| `⌘ Enter` / `Ctrl Enter` | Save the item being edited |

## Password generator

The wand icon opens the generator:
- **In the top bar:** generate a password and copy it.
- **Next to any password field:** generate one and click **Use this password** to fill the field.

Options:
- length from 8 to 64 characters
- uppercase, lowercase, digits and symbols
- **avoid look-alike characters** (`I l 1 O 0 o`)

Passwords come from the browser's cryptographic random number generator. Every selected character set is guaranteed to appear at least once.

## Password health

**Password health** in the sidebar checks the passwords on logins and servers:

| Issue | Meaning |
|---|---|
| **Weak** | Estimated strength under 60 bits. Short, simple, or patterned (`abc`, `111`). |
| **Reused** | The same password is used on more than one item. |
| **Old** | Not changed in over a year. |

Items with issues show a ⚠ in the list and a warning in their detail view. Click an item in the report to open it and fix it. The analysis runs entirely in your browser.

## Locking

The vault locks:
- after **5 minutes** without activity (configurable)
- when you switch tabs or minimise, if **Lock when hidden** is on
- when you press `L` or click the lock icon
- when you sign out

Locking removes the key and all decrypted data from memory. If a copied secret is still waiting to be cleared, the clipboard is wiped straight away.

## Backups

### Export

**Settings → Backup → Export** downloads `vault-backup-YYYY-MM-DD.json`.

- The file is **encrypted**. It contains only ciphertext plus the information needed to check the key.
- It can only be opened with the encryption key that was active **when you exported it**.
- Store it somewhere other than Supabase, such as a USB drive or a different cloud account.

### Import

**Settings → Backup → Choose file**, then enter the key the backup was made with.

- Imported items are **added** to the vault and re-encrypted with your current key.
- Nothing is deleted or overwritten, so importing the same file twice creates duplicates.
- You can import a backup made with an old key, even after changing your key.

## Changing your encryption key

**Settings → Encryption key → Change**

1. Enter your current key and the new key twice.
2. Every item is re-encrypted with the new key in a single atomic operation. If it fails, nothing changes.
3. Your other devices will ask for the new key the next time they unlock.

**Backups made before the change still need the old key.** Export a fresh backup afterwards.

## Signing out

Go to **Settings → Account → Sign out**. Signing out also locks the vault. You'll need a new email code to sign in again.
