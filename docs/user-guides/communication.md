# Communication

Scheduler-driven emails that go out on their own, plus the log that keeps you honest about what was sent.

## Reminder types

| Type | Trigger | Default |
|---|---|---|
| **Class reminder** | Hours before a session, to students who train that course's discipline | On, 24h before |
| **Payment reminder** | Once when an invoice enters the due-soon window; once more after N days overdue | On, 3 days before due / 7 days overdue |
| **Birthday email** | On the day (Feb 29 birthdays only in leap years) | On |
| **Trial follow-up** | One email per open trial after N days in the pipeline without converting | On, after 3 days |
| **Agreement reminder** | One email per student per unsigned or out-of-date agreement (version-keyed) | On |
| **Verification reminder** | One email per trainer for an expiring/expired credential, weekly until renewed (fallback staff recipients when the trainer has no email) | On, 60 days before expiry |

Each type is individually toggleable with its own timing window under **Admin → Communication**. Subjects and bodies are editable under **Admin → Templates**, with a sample-send to test delivery — see [Templates](../configuration/templates).

## Email campaigns

**Admin → Campaigns** (requires `communications:edit`) sends a one-off email to a group in three steps: choose an **audience** (all active members, a location, a discipline, a course, or overdue balances) and see the live recipient count with skipped opt-outs/dedupes; write the **subject and message** with `{{studentName}}`, `{{appName}}` and `{{locationName}}` token chips while the preview shows the school-branded email; then **review and confirm** to queue it. **Save draft** stores the campaign without sending it — queue it later from Recent campaigns or its detail page. Each campaign has a **View** page with the message and per-recipient delivery status. Tokens are filled in per recipient at send time. Saving a draft keeps the audience definition; the recipient list is rebuilt when the draft is queued and re-checked for opt-outs, inactive members and current email addresses at send time. Failed campaign recipients are retried on the next scheduler pass up to three attempts.

## Recipients

Emails go to the student's address, falling back to the **guardian** when the student has none. Students with neither are skipped — they also can't use the member portal.

## Deduplication

Every send writes a log row whose key enforces **once-per-period** semantics: a repeated scheduler tick, a restart, or a re-run never sends the same reminder twice. When SMTP isn't configured, the whole pass bails out before sending so keys are never burned by a broken configuration.

## The email log

**Admin → Email log** opens with a summary strip (failed in the last 24 hours, failed total, sent total) and **All / Sent / Failed** tabs with counts, alongside type, recipient and date filters. Each row can be expanded to show the recipient, type, sent by, sent at, subject, dedup key and full error; the dashboard shows a chip when recent sends failed.

- **Retry** — re-send a failed email (or one whose sending claim was abandoned for over two minutes) with one click. Tokens are regenerated from current data, so a retried class reminder reflects the session's latest time. Fresh in-flight sends show as **Sending**; types that cannot be rebuilt (reset links, booking confirmations, campaigns, invites, agreement and verification reminders) show an explicit **Not retryable here** reason instead.
- **Retention** — log rows are pruned by the scheduler (default 14 days; see [Email Log](../configuration/email-log)).

## Permissions

| Action | Permission |
|---|---|
| View email log | `audit:view` |
| Retry email sends | `settings:manage` |
| Manage reminder settings, templates, and campaigns | `communications:edit` |
