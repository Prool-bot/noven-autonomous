# NOVEN X OAuth setup

This document describes the one-time setup for the X account connection. The Worker implements OAuth 2.0 Authorization Code with PKCE and stores the token response encrypted in Cloudflare KV. It does not publish posts.

## Production endpoints

- OAuth landing page: `https://noven-digital.oleh-protasoff.workers.dev/oauth/x`
- Deployment/configuration health: `https://noven-digital.oleh-protasoff.workers.dev/oauth/x/health`
- Exact X callback / redirect URI: `https://noven-digital.oleh-protasoff.workers.dev/oauth/x/callback`

Use the callback URI exactly as written in the X Developer Console.

## Cloudflare Worker secrets

In Cloudflare Dashboard → Workers & Pages → `noven-digital` → Settings → Variables and Secrets, add the following as **Secret** values (not plain-text variables):

- `X_CLIENT_ID` — OAuth 2.0 Client ID shown by the X Developer Console after the app's OAuth settings are saved.
- `X_CLIENT_SECRET` — OAuth 2.0 Client Secret. Never put it in GitHub, source files, chat, or a URL.
- `OAUTH_ENCRYPTION_KEY` — Base64 encoding of 32 cryptographically random bytes. Used as the AES-256-GCM key for token encryption.
- `NOVEN_OAUTH_ADMIN_KEY` — A separate, long random passphrase protecting the OAuth start form.

Generate the two local secrets in PowerShell (the values are printed only in the local terminal):

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[Convert]::ToBase64String($bytes) # Save as OAUTH_ENCRYPTION_KEY

$admin = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Fill($admin)
[Convert]::ToBase64String($admin) # Save as NOVEN_OAUTH_ADMIN_KEY
```

Do not send either generated value to anyone. If PowerShell's random generator API is unavailable, use a trusted password manager's random generator for the admin key and a cryptographically secure local generator for the 32-byte encryption key.

The Wrangler configuration declares an `OAUTH_KV` binding without a namespace ID so Wrangler can provision the namespace during deployment. Confirm that the binding exists in the Worker after deployment. Do not manually create a second namespace unless deployment reports that automatic provisioning failed.

## X Developer Console

After the Worker routes are live:

1. Select **Read and write** permissions.
2. Select **Web app, automated app or bot (Confidential client)**.
3. Set the Callback URI / Redirect URL to the exact callback URI above.
4. Set Website URL to `https://noven-digital.oleh-protasoff.workers.dev`.
5. Save the settings and configure the resulting OAuth Client ID and Client Secret as Cloudflare Worker secrets.

Do not enable email access or Direct Messages; they are not required.

## Authorization

1. Open `/oauth/x` on the production site.
2. Enter the private `NOVEN_OAUTH_ADMIN_KEY` in the form. Do not share it in chat.
3. Complete X authorization in the X-hosted consent screen.
4. The callback exchanges the short-lived authorization code immediately, validates state and PKCE, and encrypts the access/refresh token response before storing it in KV.

A successful callback confirms encrypted token storage only. It deliberately does not call the X user-profile API, so the connection flow does not incur a billable user read. The authorized account identity is not independently verified at this stage. No post is published. Any later API read or post creation must be evaluated against the current pay-per-use price list and the available credit balance first.

## Security notes

- OAuth state is random, single-use, and expires after ten minutes.
- The PKCE verifier is stored only in KV for the short authorization window.
- Access and refresh tokens are encrypted with AES-256-GCM before KV storage.
- OAuth secrets and token values are never written to the Git repository or returned to the browser.
- The authorization callback performs only the OAuth token exchange and KV storage; it does not make billable X API resource reads.
- The callback URI must remain an exact match in the X Developer Console.


### Refresh-token lifecycle

When X returns a replacement refresh token, NOVEN stores it. If a refresh response omits a replacement refresh token but includes a new access token, NOVEN retains the previously stored refresh token rather than discarding it. If no new access token is returned, refresh fails safely and the existing encrypted record remains unchanged.


## X Activity webhook receiver

The Worker exposes `POST/GET /webhooks/x` at:

`https://noven-digital.oleh-protasoff.workers.dev/webhooks/x`

The endpoint uses the existing `X_CLIENT_SECRET` Worker secret to validate X CRC requests and HMAC signatures. No new credential is required. It stores only event metadata keyed by `event_uuid` in the existing `OAUTH_KV` namespace for 14 days; it does not store full post text, user profiles, or send replies.

After deploying with `npx wrangler deploy`, register the webhook using the X API app-only Bearer Token through the official `POST /2/webhooks` endpoint. Do not paste the Bearer Token into GitHub or chat. The webhook must pass X's CRC check before it can be used. Event subscriptions are a separate step and should be created only after reviewing the event pricing and required user-context scopes. Initially subscribe only to events necessary for monitoring, and do not enable automated replies.
