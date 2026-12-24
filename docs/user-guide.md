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
| **File** | One or more files, such as scans of a passport or recovery-code PDFs |

Every record can also have:
- **Notes:** rich text.
- **Custom fields:** any label and value. Click the lock icon to mark a field as secret, which hides it like a password.
- **Attachments:** files of up to 25 MB each (see [Files](#files)).
- **Tags:** type a tag and press Enter. Tags appear in the sidebar as filters.
- **Favorite:** the star icon.

## Everyday use

- **Copy:** every field has a copy button. Secret values are wiped from the clipboard after 30 seconds by default (see Settings).
- **Reveal:** the eye icon shows a hidden value. Values are hidden again when you open another item.
- **Open website:** login records have an open-link button.
- **Search:** press `/`, or click the search box.
  - Search covers titles, usernames, websites, tags, non-secret fields, file names and notes.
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

## Files

Any record can hold files, and the **File** type is a record made just for them.

- **Add:** in the edit dialog, click **Add files** or drag files onto the file box. Each file can be up to **25 MB**.
- Files are **encrypted in your browser** when you click **Save**, then uploaded. Until then they show as *Not saved yet*.
- **Download:** the download icon decrypts the file and saves it with its original name.
- **Preview:** PNG, JPEG, GIF, WebP and AVIF images can be viewed in the app with the eye icon.
- **Remove:** click ✕ next to a file in the edit dialog and save. Deleting a record also deletes its files.

**Settings → Files** shows how many files you store and their total size. **Clean up** deletes stored files that no record uses any more, which can be left behind if a save or delete is interrupted. Files uploaded in the last hour are never removed.

The Supabase free plan includes 1 GB of file storage.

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

There are two kinds of backup in **Settings → Backup**:

| Backup | File | Contains | Use it for |
|---|---|---|---|
| **Full backup** | `vault-backup-YYYY-MM-DD.zip` | Every item **and every file** | Regular backups, and moving to a new Supabase project |
| **Items only** | `vault-backup-YYYY-MM-DD.json` | Every item, no files | A small, quick backup |

- Both are **encrypted**. They contain only ciphertext plus the information needed to check the key. Files are copied into the `.zip` exactly as they are stored, still encrypted.
- A backup can only be opened with the encryption key that was active **when you exported it**.
- Store backups somewhere other than Supabase, such as a USB drive or a different cloud account.
- **An items-only backup does not protect your files.** If your Supabase project is lost, restoring it brings back the items, but their files can't be opened. Use a full backup if you have files.

The full backup downloads every file first, so it can take a while for a large vault. If a file can't be found in storage, it's left out and you're told how many are missing.

### Import

**Settings → Backup → Choose file**, pick a `.zip` or `.json` backup, then enter the key the backup was made with.

- Imported items are **added** to the vault and re-encrypted with your current key.
- Files in a full backup are uploaded back to storage. Files that are already there are skipped.
- Nothing is deleted or overwritten, so importing the same file twice creates duplicate items (the duplicates share the same stored files).
- You can import a backup made with an old key, even after changing your key.
- Older `.json` backups from before files existed still import as before.

## Changing your encryption key

**Settings → Encryption key → Change**

1. Enter your current key and the new key twice.
2. Every item is re-encrypted with the new key in a single atomic operation. If it fails, nothing changes. Files keep their own keys, which are stored inside the items, so they aren't re-uploaded.
3. Your other devices will ask for the new key the next time they unlock.

**Backups made before the change still need the old key.** Export a fresh backup afterwards.

## Signing out

Go to **Settings → Account → Sign out**. Signing out also locks the vault. You'll need a new email code to sign in again.
