# Firebase setup

Secret Vault uses Firebase for two things:

- **Authentication:** passwordless email-link sign-in.
- **Cloud Firestore:** stores the encrypted records.

Everything here fits in the free **Spark** plan. Allow about 10 minutes.

You'll end up with four values for your `.env` file and a deployed set of security rules.

---

## 1. Create a project

1. Open the [Firebase console](https://console.firebase.google.com) and click **Create a project**.
2. Pick a name, e.g. `my-vault`. Note the **project ID** shown under the name, e.g. `my-vault-1a2b3`.
3. Google Analytics is not used. You can turn it off.
4. In **Project settings (⚙) → General**, set **Public-facing name** to something recognisable like "My Vault". It appears in the sign-in email.

## 2. Register a web app and copy its config

1. On the project overview page, click the **Web** icon (`</>`).
2. Enter any nickname. Leave **Firebase Hosting unchecked**, because you host the app yourself.
3. Firebase shows a `firebaseConfig` object. Copy these values:

   | `firebaseConfig` key | Environment variable |
   |---|---|
   | `apiKey` | `FIREBASE_API_KEY` |
   | `authDomain` | `FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `FIREBASE_PROJECT_ID` |
   | `appId` | `FIREBASE_APP_ID` |

   You can find them again later under **Project settings → General → Your apps**.

> These values are **not secrets**. Every Firebase web app sends them to the
> browser. Your data is protected by the security rules (step 5) and your
> encryption key, not by hiding this config.

## 3. Enable email-link sign-in

1. Go to **Build → Authentication** and click **Get started**.
2. On the **Sign-in method** tab, open **Email/Password**.
3. Turn on **Email/Password**. Firebase requires it as the parent setting.
4. Turn on **Email link (passwordless sign-in)**, then click **Save**.

The app never shows a password field. Only the email link is used.

## 4. Authorize your domain

The emailed link only works on domains Firebase knows about.

1. Go to **Authentication → Settings → Authorized domains** and click **Add domain**.
2. Enter the domain you'll serve the vault from, e.g. `vault.example.com` (no `https://`, no path).

`localhost` is already listed, so local testing works without changes.

## 5. Create the Firestore database

1. Go to **Build → Firestore Database** and click **Create database**.
2. Pick a **location** close to you or your server. This can't be changed later.
3. Choose **Start in production mode**.

## 6. Deploy the security rules

The rules in [`firestore.rules`](../firestore.rules) make sure only *your* verified email can touch the vault. They also only accept encrypted payloads.

1. Edit `allowedEmails()` and put your email in **lowercase**. Add more addresses separated by commas if needed.

   ```
   function allowedEmails() {
     return ['you@yourdomain.com']; // ALLOWED_EMAILS
   }
   ```

   This list must match the `ALLOWED_EMAIL` environment variable.

2. Deploy the rules using **either** of these:

   - **Firebase CLI** (needs Node.js):
     ```bash
     npx firebase-tools@15 login
     npx firebase-tools@15 deploy --only firestore:rules --project <your-project-id>
     ```
   - **Console:** open **Firestore Database → Rules**, replace the contents with your edited `firestore.rules`, and click **Publish**.

> If you don't want your email in a public fork, keep your edited rules file
> outside the repository and publish it from the console.

## 7. Recommended hardening (optional)

These steps aren't required, but they're worth doing.

- **Block new sign-ups.** Your Firebase API key is public, so anyone could call Firebase directly and create an account in your project. They still can't read anything, because the rules block them, but it adds junk users and uses your email quota.
  1. Sign in to the vault once, so your own account exists.
  2. Then go to **Authentication → Settings → User actions** and turn off **Enable create (sign-up)**.
- **Restrict the API key.** In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), open the key named *Browser key (auto created by Firebase)*. Under **Application restrictions**, choose **Websites** and add:
  - `https://vault.example.com/*`
  - `http://localhost:*/*` (for local development)
- **Turn on budget alerts** in Google Cloud if you ever upgrade from the free plan.

## Checklist

- [ ] Web app registered, and the 4 config values copied
- [ ] Email/Password **and** Email link sign-in enabled
- [ ] Your domain added to Authorized domains
- [ ] Firestore database created in production mode
- [ ] `firestore.rules` edited with your email and deployed

Next: [Configuration](configuration.md) → [Deployment](deployment.md).
