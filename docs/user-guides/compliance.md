# Documents & Consent

Health information and signed agreements — the onboarding compliance flow: collect medical context, present the school's documents, and capture signatures.

## Health & medical information

The student form and record carry a **Health & medical** section with three free-text prompts:

- **Prescribed medications** that may impair reaction time or judgement
- **Conditions** staff should be aware of (asthma, epilepsy, …)
- **Illnesses or injuries** that may affect training

This is sensitive information (PHI). It is **not visible to every staff role**: a dedicated **`students:medical`** permission gates the section — seeded onto **Admin** and **Trainer**, not **Viewer**. Custom roles can grant or withhold it independently. It is deliberately **not collected on the public booking page** (an unauthenticated surface); staff complete it during onboarding or the first visit.

## The agreement documents

Each school manages its own set of agreements — the three seeded starters
(privacy notice, informed consent, safety expectations) are placeholders to
replace, and more can be added. All are read + signed by the member (or
their guardian):

- **Privacy information notice** (seeded) — what personal and health data
  you collect, why, and how it's handled
- **Informed consent** (seeded) — acknowledgement that martial arts is a
  contact activity and its risks
- **Safety expectations** (seeded) — what may/may not be worn, respect and
  discipline on the mats
- **Anything you add** — e.g. a code of conduct; add/rename/disable/delete
  documents under [Admin → Documents](../configuration/documents), and the
  title is the name members see everywhere

Signing is per document **version**: saving an edit creates a new version
and every member must re-sign it. Version-change only — no time-based
expiry.

Documents are managed under **Admin → Documents** (`settings:manage`) — add,
rename, disable, or delete freely. Each document has a title and a Markdown
body; **saving creates a new version** (starting from version 0, your first
edit reads as version 1) — the previous version and its signatures stay as
history, and every member must **re-sign the new version**
(version-change-only renewal; no time-based expiry). Seeded with generic
placeholder text — replace it before go-live.

## Signing

Two paths, both recorded against the document version:

- **Digital (portal)** — the member's [portal link](./member-portal) shows a **Documents & consent** section with each document rendered in full; the reader ticks a confirmation, types their name, and signs. The signature (name, date, method `portal`) appears instantly on the staff-side record. The guardian fallback covers minors.
- **Paper (staff-recorded)** - print the form (**Print form** on the student's compliance card): branded PDF with the document text plus the member's name and signature/date lines. After signing in person, staff use **Record signature** (date + who signed) - audit-logged. Once a member has signed, the download reproduces the exact version they signed, with their name and signing date filled in, even if the document has since moved to a newer version.

The student record's **Agreements & consent** card shows, per document: the active version, signed state ("Signed \<date\> by \<name\>"), "Not signed", or **"Re-sign required"** when a signature exists against an older version.

## Keeping track

The **Compliance** page (sidebar → People) shows a **student × enabled-document matrix** for every active and trial member — including fully compliant students — with three summary stats at the top (fully compliant students, re-sign-required signatures, never-signed signatures). Each row shows the student's status, a **Minor** badge when their date of birth is under 18, guardian name, primary location, and per-student **x / y signed** progress; each cell is a status chip with version context:

- **Signed v1** — signed against the current version (hover/accessible title shows who signed and when)
- **Re-sign v0 → v1** — a signature exists but is stale against an older version
- **Not signed v1** — never signed for the current version

Filters for **search**, **location**, **document** (narrows matrix columns) and **status** (all / outstanding / fully compliant / re-sign required) are URL-backed and validated; **Export CSV** respects the active filters and requires `students:view`. Clicking a student opens their record directly on the Agreements tab. With `students:edit`, outstanding cells offer a compact **Record signature** button (same paper-signature sheet as the student record — portal signing stays in the member portal), and row checkboxes allow selecting students for **Remind selected**. That bulk action sends the `agreementReminder` email template to each outstanding document version, skips versions already reminded (the shared dedup key `agreement-reminder:<studentId>:<documentId>:<version>`), honours email opt-outs, requires SMTP to be configured, and writes an audit-log entry with the counts.

Two optional helpers keep it moving:

- **Agreement reminders** ([Communication settings](../configuration/communication)) — the scheduler emails each member once per outstanding document version. Because the reminder is keyed to the document's version, bumping the document re-arms it automatically; there is no separate renewal date.
- **Check-in gate** ([Memberships settings](../configuration/memberships)) — when on, QR check-in is refused while a member has an outstanding agreement, mirroring the overdue-balance suspension. Staff marking attendance manually are never blocked.

### Reminder dedupe and retries

Both the manual **Remind selected** action and the scheduler key each reminder by `agreement-reminder:<studentId>:<documentId>:<version>` in the email log (`NotificationLog.assessmentId`) and batch-load existing log rows once per action/tick:

- A **SENT** row for a version suppresses further sends from either path (the manual action reports it as already sent).
- A **FAILED** row does not permanently silence the reminder. The manual action skips only SENT rows, so staff can retry a failed send immediately. The scheduler retries failed sends up to **3 attempts total** across ticks, then stops so a broken SMTP setup cannot keep spamming the log.
- Editing the document bumps its version, creating a fresh dedupe key and re-arming both paths.

Injuries and incidents are recorded separately in the [accident book](./incidents).

## Permissions at a glance

| Action | Permission |
|---|---|
| View medical & health information | `students:medical` |
| Edit medical fields, record signatures | `students:edit` (+ medical to see the section) |
| Edit document templates | `settings:manage` |
| View the compliance matrix and export CSV | `students:view` |
| Record a signature from the matrix, send selected reminders | `students:edit` |
| Digital signing | The member's own portal link |
