# Communication

Reminder timing and toggles. Subjects/bodies live on the [Templates](./templates) page; the results on the [Email log](./email-log).

## Campaigns (bulk email)

**Admin → Email → Campaigns** sends a one-off message to a group — dojo closures, grading notices, event reminders. The composer is a three-step flow:

1. **Audience** — pick **all active members**, a **location**, a **discipline**, a **course**, or members with an **overdue balance**. A live preview counts the reachable recipients, skipped email opt-outs, de-duplicated addresses, and members without an email. The audience is frozen when the campaign is submitted.
2. **Content** — subject and Markdown message, with token chips (`{{studentName}}`, `{{appName}}`, `{{locationName}}`) that insert at the cursor. The side preview shows the school logo and name, default locale, and the current subject/body with a sample member from the selected audience filled in. Real tokens are substituted per recipient only when the campaign is sent (student/guardian fallback email; primary location or school name for `{{locationName}}`).
3. **Review & confirm** — review audience, recipient count and message, then **Queue campaign** or **Save draft**.

- The recipient list is resolved with the student → guardian email fallback and **deduplicated**, so siblings sharing a guardian address get one copy. Members who **paused non-essential email** are skipped, and the **overdue** audience is tax-aware (an invoice with any outstanding tax still counts).
- **Drafts** are stored with status `DRAFT` (audience definition only) and excluded from the scheduler until queued from Recent campaigns or the campaign detail page. Queueing re-resolves the audience, and sending re-checks opt-outs/inactive members and current email addresses. Campaign detail (`/admin/campaigns/[id]`) shows the saved message with tokens as written (they are filled per recipient at send time) and, once queued, per-recipient delivery status (from the [Email log](./email-log)); drafts list their current resolved recipients without pending delivery statuses.
- Queued campaigns are delivered by the scheduler in batches (within a few minutes), so a large list never blocks the app. Failed recipients are retried on later ticks up to three attempts, then counted as failed; overlapping scheduler ticks claim each recipient atomically so nobody is double-sent. Per-recipient delivery and failures show in the [Email log](./email-log).
- Requires `communications:edit`. Queuing and drafting are audited; tokens are substituted into both subject and body per recipient.

## Reminder settings

| Setting | Default | Range |
|---|---|---|
| **Class reminders** | on | Hours before class: 24 (1–48) |
| **Payment reminders** | on | Days before due: 3 (0–30); overdue reminder after 7 days (1–90) |
| **Birthday emails** | on | On the day (Feb 29 birthdays only in leap years) |
| **Trial follow-ups** | on | Days after the booked trial class (or pipeline join for walk-ins): 3 (1–60) |
| **Booking confirmations** | on | Sent the moment a public booking creates a trial |
| **New booking alerts (staff)** | on | One alert per listed recipient; recipients start empty |
| **Agreement reminders** | on | One email per student per unsigned or out-of-date agreement (version-keyed) |
| **Verification reminders** | on | One email per trainer per expiring/expired credential on an active verification type (disabled/retired types are skipped); days before expiry: 60 (1–365); repeats weekly until renewed; falls back to configured staff recipients when a trainer has no email |

## Settings screen

Each reminder is shown as its own card with an Enabled/Off badge, a plain-language description, timing help text (hours before class, days before due / overdue, days after trial, days before expiry) and an **Edit template** link that opens that template on the [Templates](./templates) page. Recipient fields (staff booking alerts and verification fallback recipients) parse comma-separated addresses into chips inline and flag any invalid address before saving; the server still validates every address. The header also carries an **Email templates** shortcut.

## Behaviour notes

- **Class reminders** target ACTIVE/TRIAL students who train the course's discipline at the session's location — the same population that checks in.
- **Payment reminders** fire once per invoice per phase (due-soon, overdue) — never repeatedly.
- **Trial follow-ups** fire once per open trial; converted or lost trials never get one. The window counts from the class the prospect booked, falling back to the pipeline join date for walk-ins — so a follow-up is never sent before the booked trial class.
- **Booking confirmations** fire once per booking, to the prospect's email only (deduped; a duplicate submission never re-sends).
- **New booking alerts** go to every configured staff recipient whenever a public booking creates a trial (deduped per booking). Enter comma-separated addresses under Communication settings — alerts begin once at least one is saved; the [Trials sidebar badge](../user-guides/trials) is the in-app signal.
- **Agreement reminders** fire once per student per outstanding document version. Editing a document to a new version re-arms the reminder. A SENT log row suppresses further sends; failed scheduler attempts retry up to 3 total attempts, while the manual **Remind selected** action skips only SENT rows so staff can retry a failure immediately; see [Documents & Consent](../user-guides/compliance).
- All sends respect the student → guardian fallback and skip students with no email at all.
- Every send is logged (see [Email log](./email-log)); when SMTP is unconfigured the pass bails before sending so dedup keys are never burned.

Requires `settings:manage`. Changes are audited.
