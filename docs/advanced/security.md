# Security

The model behind the platform's defences, for reviewers and the curious.

## Authentication & sessions

- **Credentials auth** (Auth.js v5) — bcrypt at 12 rounds, JWT sessions with a sliding-window expiry (default 30 minutes, configurable).
- **SSO** — Microsoft Entra ID, Google, or any generic OIDC provider, configured in-app with encrypted-at-rest client secrets; first sign-ins auto-provision passwordless accounts with a chosen default role. See [Sign-in & SSO](../configuration/sso).
- **SSO-only mode + break glass** — the local form can be hidden (anti-lock-out ignored while no provider is configured), and single-use break-glass recovery URLs (valid until used by a successful SSO-only local sign-in or replaced, bcrypt-hashed, rate-limited) restore it. See the [SSO page](../configuration/sso#sso-only-mode-and-break-glass).
- **First-run setup** exists only while zero users exist; it disappears after the administrator is created.
- **Password resets** - single-use, expiring tokens (only the newest link is valid and consumption is atomic), pruned by the scheduler; per-IP rate limiting (default 1/min). SSO-only accounts are silently skipped (the IdP owns their credentials). Resetting or changing a password invalidates all existing sessions and outstanding reset links for that account.
- SSO domain restriction is enforced server-side before account linking; provisioned roles always come from the DB, never from IdP claims.

## Authorization

- **28 fine-grained `resource:action` permissions**, enforced with `requirePermission` at the start of **every** server action and page, and `requireApiPermission` (HTTP 401/403 JSON) at the start of **every** API route handler.
- UI controls are **hidden, never disabled**, when a role lacks the permission — no dead buttons.
- Admin-area access is itself permission-gated: the gear button doesn't render without any admin permission.

## Transport & headers

- **Nonce-based CSP** with `strict-dynamic`, applied to document GETs only; never rewrites headers on Server-Action POSTs/RSC requests; no `upgrade-insecure-requests`.
- All authenticated CSV exports send `Cache-Control: no-store` so student, payment, compliance and incident records are not retained by browser or intermediary caches.
- HSTS delegated to the reverse proxy (see [Reverse Proxy](../deployment/reverse-proxy)).

## Secrets & cryptography

- `AUTH_SECRET`, `APP_ENCRYPTION_KEY`, `CRON_SECRET` — environment only, never stored in the database, never returned to the client. [Admin → Health](../configuration/health) reports only whether each one is present (and whether `CRON_SECRET` is long enough); values are never displayed or included in copied diagnostics.
- **AES-256-GCM** for secrets at rest (SMTP password and OAuth2 secrets, cloud-storage credentials). Rotating `APP_ENCRYPTION_KEY` invalidates stored secrets (logged warning, no crash — re-enter them).
- **Constant-time comparison** for all secret checks (cron secret included) — no timing side channels.

## Rate limiting

Per-IP, in-memory, per process — deliberately simple for the single-container deployment. Client-IP resolution honours `TRUSTED_PROXY_COUNT`; a mismatch breaks limiting (see the warning in [Reverse Proxy](../deployment/reverse-proxy)).

## File uploads

- MIME allowlist **plus magic-byte sniffing** — a renamed executable doesn't pass.
- Size limits per file (default 20 MB) and extension allowlist, configurable in [Storage](../configuration/storage).
- Photos and attachments are served only through authenticated routes. The organization logo is the only public object route: it must load on unauthenticated booking, portal, check-in, and login pages, and it only serves logo objects.

## Public surfaces

| Surface | Protections |
|---|---|
| `/book` trial booking | Per-IP rate limit + honeypot field |
| `/checkin/[token]` | Per-location revocable token in the URL |
| `/portal` | Hashed, expiring (30-day) student or household tokens |
| `/login` break-glass | Single-use (consumed by a successful SSO-only local sign-in), no time limit, bcrypt-hashed token + per-IP rate limit |
| `/api/brand/logo` | Public by design; only serves the uploaded organization logo |
| `/api/csp-report` | Unauthenticated report sink; caps request body bytes and log-field lengths, discards malformed payloads |
| `/api/cron/run` | Constant-time secret + rate limit |

## Audit trail

Every state-changing admin action is logged with a typed action key - append-only, survives user deletion ("Deleted user"), retention-configurable (default: forever). See [Audit Log](../configuration/audit).

Server actions re-check posted record IDs before writing and turn stale or foreign IDs (deleted records, missing related rows, or an ID from another record) into a translated validation error or a safe no-op instead of an unhandled database error. Bulk student actions reject selections containing students that no longer exist.

## Dependency & supply chain

- Production dependencies are audited with `npm audit --omit=dev --audit-level=high`; CI installs from the committed lockfile with `npm ci`.
- Where an advisory is patched upstream but the direct dependency has not yet widened its version range, `package.json` carries a narrow `overrides` entry instead of a fork. Each override names a patched release, is scoped to the relying package where possible (`vitepress.vite`, `prisma.mysql2`), and is removed once the parent dependency ships the fix. Overrides are reviewed on every dependency pass; the current set is `effect`, `postcss-selector-parser`, `prisma.mysql2`, and VitePress's `vite`.
- Dependabot tracks npm packages, GitHub Actions, and Docker base images.
- Dependabot alerts, security updates, secret scanning, push protection, CodeQL, and private vulnerability reporting are enabled on the public repository.
- The Docker image is built from the pinned Node.js release and the committed lockfile, applies Debian security updates during the build, and removes the global npm/npx/corepack tooling from the runtime image (container migrations and seeding run through the local pinned Prisma CLI). Stable releases are tagged.
- See the repository [Security Policy](https://github.com/mitchelljfranklin/mitch-dojo/blob/master/SECURITY.md) for supported versions and disclosure guidance.

## Reporting

Please report vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/mitchelljfranklin/mitch-dojo/security/advisories/new) rather than opening a public issue. Never include production data, student records, medical information, or credentials in a report.
