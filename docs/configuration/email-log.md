# Email Log

Every email the platform sends, with delivery status and one-click retry.

## What's logged

Each send writes a row with: type, recipient, subject, status (`SENT` / `FAILED`), and timestamps. Failed rows include the underlying SMTP error. Filter by type, recipient and date, and switch **All / Sent / Failed** tabs with live counts (kept in the URL as `emailStatus` alongside the other filters and pagination).

A summary strip shows **failed in the last 24 hours**, **failed total** and **sent total**. Expanding a row reveals the full entry: recipient, type, sent by, sent at, subject, dedup key and the complete error message. The dashboard also shows a **failed-emails chip** when recent sends failed, linking here.

## Retry

Failed sends get a **Retry** action (`settings:manage`):

- Tokens are regenerated from **current data** — a retried class reminder uses the session's latest time; a retried portal-link email issues a fresh magic link.
- The retry is recorded against the same log row, so the history stays in one place.
- Password-reset emails are **never** retried — reset links are single-use by design; the row explains it is not retryable here.
- Booking confirmations are **never** retried either — the class details only exist in the booking itself; contact the prospect directly instead.
- Other non-rebuildable types (campaigns, invites, staff booking alerts) show **Not retryable here** with the reason instead of a Retry button.

## Retention

| Setting | Default | Notes |
|---|---|---|
| **Email log retention** | 14 days | 0 keeps rows forever; pruned by the scheduler |

Permissions: view with `audit:view`; retry and change retention with `settings:manage`.
