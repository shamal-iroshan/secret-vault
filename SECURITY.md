# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report them privately through GitHub: go to the repository's **Security** tab and click **Report a vulnerability**.

Please include:
- what's affected (encryption, database RLS policies, the Docker image, the web app)
- steps to reproduce, or a proof of concept
- the impact you expect

You'll get an acknowledgement as soon as possible. Once a fix is available, the issue will be disclosed in the release notes.

## Scope

**In scope:**
- weaknesses in the client-side encryption or key handling
- RLS policies or database functions that allow access beyond the configured owner
- XSS or CSP bypasses in the web app
- problems with the Docker image or its default configuration

**Out of scope:**
- weak passphrases chosen by users
- compromised devices or browser extensions
- misconfigured deployments that don't follow the documentation

See [docs/security.md](docs/security.md) for the design and threat model.
