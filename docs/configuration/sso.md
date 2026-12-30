# SSO (Single Sign-On)

Staff can sign in through an identity provider instead of (or alongside) email and password. Three provider types are supported:

| Provider | Auth.js id | Notes |
|---|---|---|
| **Microsoft Entra ID** (Azure AD) | `microsoft-entra-id` | Multi-tenant `common` endpoint; scope per-user via the allowed-domain setting |
| **Google Workspace** | `google` | Standard OAuth2 |
| **Custom OIDC** | `oidc` | Any OpenID Connect provider — Okta, Auth0, Keycloak, Authentik, Authelia, VoidAuth, … |

Configuration is in-app under **Admin → Sign-in & SSO** (requires `settings:manage`). No SSO env vars — everything is DB-backed, with client secrets AES-256-GCM encrypted at rest and never returned to the client.

## Setting a provider up

1. **Create the OAuth client in your IdP** with the callback URL:
   - Entra ID: `https://your-dojo.example.com/api/auth/callback/microsoft-entra-id`. Add the optional ID-token claims `email` and `xms_edov` (Email verified domain owner) so first-time sign-ins can verify and match the email address.
   - Google: `https://your-dojo.example.com/api/auth/callback/google`
   - Custom OIDC: `https://your-dojo.example.com/api/auth/callback/oidc`. Include `email_verified` in the ID-token claims so first-time sign-ins can verify the email address.
2. Go to **Admin → Sign-in & SSO**.
3. Select the provider card, tick **Enable**, and paste the **client ID** and **client secret** ("leave blank to keep" preserves a stored secret).
4. For Custom OIDC, also set the **display name** (shown on the login button) and the **issuer URL** (e.g. `https://your-org.okta.com/oauth2/default`).
5. Optionally restrict sign-ins to an **allowed email domain** (e.g. `yourdojo.com`).
6. Choose the **default role for new SSO users** (see provisioning below).
7. **Save** and test with a real account.

A provider only appears on the login page when it is enabled **and** fully configured (client ID + stored secret) — a half-configured provider never shows a button that dead-ends.

**Admin → Sign-in & SSO** uses the same provider-selector pattern as Storage: three provider cards (Microsoft Entra ID, Google Workspace, Custom OIDC) each show an **On**/**Off** badge, and selecting a card reveals that provider's settings panel — Client ID, secret, optional OIDC display name/issuer, and the exact callback URLs computed from `APP_URL` — the staff callback (`/api/auth/callback/microsoft-entra-id`, `/api/auth/callback/google`, or `/api/auth/callback/oidc`) and the member portal callback (`/api/learner-auth/callback/microsoft-entra-id`, `/api/learner-auth/callback/google`, or `/api/learner-auth/callback/oidc`) — each in a read-only field with a **Copy** button. Multiple providers can be enabled at once; switching selection keeps every provider's values. Provisioning and access controls (default role, allowed email domain, and disabling local sign-in) are grouped in a **Provisioning & access** panel with a persistent neutral anti-lock-out callout explaining that SSO-only mode is ignored without a fully configured provider and that a valid break-glass URL restores the local form. The break-glass URL is shown only when generated on that page and is never recoverable later; the break-glass panel shows whether a recovery URL is active and when it was generated.

## First sign-in & provisioning

| Situation | What happens |
|---|---|
| SSO identity already linked | Signs in as that user |
| Email matches an existing account (verified email) | **Links** the identity to that account (passwordless link; local password untouched) |
| No match, verified email, default role selected | **Auto-provisions** a passwordless account with the configured default role |
| No match, no default role selected (“No provisioning”) | Sign-in is denied; existing identity/email matches still sign in |
| Email unverified or `email_verified` omitted | Sign-in is denied for any unlinked identity |

- Email-based linking, invite acceptance and provisioning require a verified-email signal from the IdP: `email_verified: true` for Google or custom OIDC, or `xms_edov: true` for Entra ID (mapped to the same check because Entra does not emit `email_verified`). An omitted claim is treated as unverified. Already-linked identities still sign in without re-checking the email claim.
- Provisioned users have **no local password** — they can't use the email/password path or self-reset.
- The Users manager shows an **SSO** or **Local** badge per user; password reset is only offered for local accounts.
- Email matching is case-insensitive and concurrent first sign-ins are race-safe: provisioning serializes through a transaction so two attempts cannot create duplicate accounts or orphan identities.
- If a configured default role was deleted, provisioning **falls back to Viewer**; if no default role is selected, or no valid fallback role exists, sign-in is denied.
- Sign-ins are audit-logged (`LOGIN`) like every other authentication.

## SSO-only mode and break glass

Ticking **Disable email/password sign-in (SSO only)** does two things: it hides the local login form **and** rejects local credentials at the sign-in callback — so a hidden form can't be bypassed by posting to the credentials endpoint directly. (Passwordless SSO accounts can never use it anyway.) Two safety rails:

- **Anti-lock-out** — the flag is ignored while zero SSO providers are fully configured, and the save action refuses the combination outright. A mis-click can never lock everyone out.
- **Break glass** — click **Generate URL** on the SSO page to create a single-use recovery URL (`/login?breakGlass=<token>`):

  - **No time limit**: a recovery URL stays valid until a successful local sign-in consumes it or you generate a new one. Legacy URLs created under the previous 24-hour rule keep their original expiry until they expire or are replaced. Rate-limited per IP (configurable on the same page). It only activates while SSO-only mode is active (local sign-in disabled with a fully configured provider); when local sign-in is already available, the form shows normally and a recovery URL is neither needed nor consumed.
  - Only a bcrypt hash is stored — the URL is **shown once**, so copy it somewhere safe (password manager, sealed envelope). Generating a new one revokes the old and clears any active local-sign-in grant.
  - Opening it restores the local form, shows a visible **Break-glass URL active** notice explaining that local sign-in is available for this one-time visit, and mints a short-lived (15-minute) local sign-in grant. Opening the link or a failed sign-in does not consume it; a **successful local credentials sign-in** consumes the recovery URL and closes the grant. The resulting login is a normal credentials sign-in (rate-limited, audited). The SSO page shows whether a recovery URL is active and when it was generated.
  - The recovery URL only restores the local form; it does not create or reset a password. SSO-provisioned accounts are passwordless, so keep at least one local staff account with a known password.

## Member portal SSO

Member accounts reuse the same provider configuration, but they are a second Auth.js instance with its own base path. Register the member callback URLs in each IdP **in addition to** the staff URLs:

- Entra ID: `https://your-dojo.example.com/api/learner-auth/callback/microsoft-entra-id`
- Google: `https://your-dojo.example.com/api/learner-auth/callback/google`
- Custom OIDC: `https://your-dojo.example.com/api/learner-auth/callback/oidc`

Unlike staff SSO, member SSO is **invite-only**: an unknown email is never auto-provisioned. A verified email must match an existing member account or a pending invitation. Disable a member account to revoke access, including existing learner sessions and linked legacy portal-link tokens; the IdP account itself remains untouched.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Provider button doesn't appear | Provider disabled, or client ID/secret not saved or the stored secret cannot be decrypted (e.g. after `APP_ENCRYPTION_KEY` changed — re-save the secret) |
| `Sign-in was denied` after IdP login | Allowed-domain restriction, disabled account, or an unlinked email without a verified-email signal (`email_verified: true` for Google/OIDC; optional Entra claims `email` + `xms_edov: true`) |
| SSO silently stopped working after a key rotation | `APP_ENCRYPTION_KEY` changed — stored secrets are undecryptable; re-save them |
| Callback URL mismatch | `APP_URL` (or an explicit `AUTH_URL`) must match the redirect registered in the IdP |

## Security notes

- Client secrets are encrypted (AES-256-GCM) and only presence booleans reach the client.
- Domain restriction is enforced server-side before any account linking; it's never trusted from the IdP.
- The credentials provider remains rate-limited as before — SSO adds a surface, it doesn't weaken the existing one.
- MFA belongs at the IdP — enable it there (Entra ID conditional access, Google 2SV, etc.).
