# Scheduling

The built-in job runner that keeps the platform ticking.

## What runs

Every **5 minutes** (Node runtime only — never on edge):

| Job | Purpose |
|---|---|
| **Reminders** | Class, payment, birthday, trial follow-up, agreement and verification emails ([Communication](./communication)) |
| **Invoice generation** | Recurring invoices for active enrollments ([Memberships](./memberships)). Plans marked **Charge only with attendance** generate only when the member has trained since the previous invoice — skipped cycles are reported in the run result. |
| **Membership hold auto-resume** | Resumes paused enrollments whose scheduled resume date has arrived ([Memberships](./memberships)) |
| **Queued campaigns** | Drains queued bulk-email batches (25 recipients per campaign, up to 500 per tick) ([Communication](./communication#campaigns-bulk-email)) |
| **Retention pruning** | Audit log and email log when their retention setting is above 0 |
| **Token pruning** | Expired portal-link tokens, expired learner invites, and used or expired learner sign-in and password-reset tokens; staff password-reset tokens older than 7 days |
| **Orphan-file sweep** | Deletes storage files no longer referenced by any record |
| **Session generation** | Keeps the next 14 days of class sessions present, so check-in and attendance always have rows even if nobody opens the schedule. Dates covered by a [calendar break](../user-guides/classes#calendar-breaks) are skipped |

Session generation also runs on view (opening the schedule or a course page) for immediacy — both paths are idempotent.

## Controls

| Setting | Default | Notes |
|---|---|---|
| **Internal scheduler** | on | Turn off to drive jobs externally |

The screen shows a **Scheduler status** card with the current trigger mode, the interval (every 5 minutes), the actual **last run** from the scheduler's persisted `cron.lastRun` timestamp, and an estimated **next run** derived from the last run plus the 5-minute interval (only while the internal scheduler is on; "Never" when there is no last run or the internal scheduler is off). A **What runs each time** card lists the real jobs in plain language: class session generation, recurring invoices and hold auto-resume, reminders (class, payment, birthday, trial follow-up, agreement and verification), campaign batches, retention/token pruning, and the orphan-file sweep. A **Timezone** callout warns when `TZ` is unset (calendar-day jobs run in UTC server time) or confirms the configured server timezone.

## External trigger

For container platforms that sleep, or to consolidate scheduling, disable the internal runner and hit the endpoint on your own cron. The external trigger card shows the real endpoint URL built from `APP_URL` with a copy button, the method (`GET`), and an example using a placeholder secret — the secret itself is never echoed:

```bash
curl -H "x-cron-secret: $CRON_SECRET" https://your-dojo.example.com/api/cron/run
```

- The secret is sent in the `x-cron-secret` header, required in production, compared in **constant time**, and requests are rate-limited per IP (a missing or wrong secret returns `401`).
- External calls and the internal scheduler share a lock so runs never overlap (`409` if a run is already in progress). Disable the internal scheduler when external triggers should be the only source.
- Rotating `CRON_SECRET` in the environment and restarting the app invalidates the old value immediately; update the cron job header to match.
- Every 5 minutes matches the internal cadence. Idempotent by design — repeated triggers never double-send ([dedup](./communication#deduplication)).
- The screen intentionally does not offer a **Run now** button; trigger jobs with the external endpoint or wait for the scheduler tick.

See [Cron & Scheduler](../advanced/cron) for the full job reference.

Requires `settings:manage`. Changes are audited.
