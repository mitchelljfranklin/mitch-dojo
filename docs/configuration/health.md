# Health

**Admin → Health** (`settings:manage`) shows the runtime status of the deployment and which configuration items still need attention. Each check carries a status icon and text label (Healthy / Warning / Action needed) so status is never colour-only.

## Checks

| Check | What it verifies |
|---|---|
| **Application** | Process is running, with version, commit, build time, uptime and heap memory |
| **Database** | A safe `SELECT 1` probe, plus the configured provider (PostgreSQL server or embedded PGlite) |
| **Storage** | For local disk: a self-cleaning write/read/delete probe under `healthcheck/` and current file count/usage under `DATA_STORAGE_PATH`. For S3/Azure: whether credentials and bucket/container settings are complete (run the live connection test on the [Storage](./storage) page) |
| **Email delivery** | Whether an SMTP host is saved, and whether `APP_URL` points at a loopback address (which breaks email links) |
| **Scheduler** | Whether the internal scheduler is on, the last run time (from `cron.lastRun`), the estimated next run (last run + 5 minutes), staleness (older than 15 minutes) and whether `TZ` is set |
| **Auth & secrets** | Presence only of `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and `CRON_SECRET` (missing/too-short warnings; values are never shown or logged), plus whether any SSO provider is enabled |

Each check links to the relevant admin page (Storage, Email, Communication, Email log, Scheduling, Sign-in & SSO) when the role has the permission to open it — as a fix link for checks that need attention, or an **Open** link for healthy checks.

## Summary, deployment details and diagnostics

- A summary callout states either **All checks passed** or a separate sentence for the checks needing attention and/or warnings (zero counts are omitted), along with the time the page was checked and a **Refresh** button that re-runs every check. A malformed `cron.lastRun` or storage test timestamp is treated as not recorded instead of failing the page.
- **Deployment details** lists the App URL, timezone (`TZ`, or UTC when unset), storage provider, database provider and — in PGlite mode only — the data directory. Secret values and connection strings are never included.
- **Copy diagnostics** copies a safe JSON bundle (version, commit, build time, App URL, timezone, providers, overall status and each check's status/codes) for support requests. It never contains secrets.

The `/api/health` route remains a minimal unauthenticated `{ "status": "ok" }` probe for container health checks; operational details stay behind this authenticated admin screen.

Requires `settings:manage`.
