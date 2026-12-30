# Email Log

Every email the platform sends, with delivery status and one-click retry.

## What's logged

Each send writes a row with: type, recipient, subject, status (`SENT` / `FAILED`), and timestamps. Failed rows include the underlying SMTP error. Filter by type, recipient and date, and switch **All / Sent / Failed** tabs with live counts (kept in the URL as `emailStatus` alongside the other filters and pagination). The type filter covers every current send type, including grading invitations, agreement and verification reminders, and learning-portal auth emails; those newer template/system types are not retryable from the log.

A summary strip shows **failed in the last 24 hours**, **failed total** and **sent total**. Expanding a row reveals the full entry: recipient, type, sent by, sent at, subject, dedup key and the complete error message. The dashboard also shows a **failed-emails chip** when recent sends failed, linking here.

## Retry

Failed sends get a **Retry** action (`settings:manage`). A **Retry policy** callout above the table lists the supported types — portal links, class reminders, payment reminders, birthdays, trial follow-ups and test emails — and notes that campaigns and invites are not retryable here:

- Tokens are regenerated from **current data** — a retried class reminder uses the session's latest time; a retried portal-link email issues a fresh magic link.
- The retry is recorded against the same log row, so the history stays in one place.
- Password-reset emails are **never** retried — reset links are single-use by design; the row explains it is not retryable here.
- Booking confirmations are **never** retried either — the class details only exist in the booking itself; contact the prospect directly instead.
- Other non-rebuildable types (campaigns, invites, staff booking alerts) show **Not retryable here** with the reason instead of a Retry button. The callout summarizes this policy so operators know before sending bulk mail that campaigns cannot be retried from the log.
- A claim left in `SENDING` by an interrupted worker is treated as abandoned after two minutes: the scheduler reclaims it, and for retryable template types (portal links, class/payment reminders, birthdays, trial follow-ups, test emails) the row becomes retryable here too. Fresh in-flight claims show as **Sending** and are left alone to prevent double sends; agreement and verification reminder rows still show **Not retryable here**.

## Retention

| Setting | Default | Notes |
|---|---|---|
| **Email log retention** | 14 days | 0 keeps rows forever; pruned by the scheduler. Rows carrying a dedupe/claim key (reminders, campaigns, grading invites, etc.) are retained so one-time sends are not re-armed |

Permissions: view with `audit:view`; retry and change retention with `settings:manage`.
