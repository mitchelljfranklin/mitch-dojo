# Students

The students list is the heart of Mitch‑Dojo — everyone who trains (or has trained) at your school.

## Student record

Each student has:

- **Identity** — first/last name, email, phone, date of birth, structured address (line, city, state, postcode, country)
- **Photo** - shown on the record, attendance sheets, and progression pages; removing a photo is confirmed and takes effect when you save the student
- **Contacts** — guardian (name, email, phone, and their **relationship** to the student) and emergency contact; emails fall back to the guardian when the student has no address
- **Status** — `TRIAL` → `ACTIVE` → `INACTIVE` / `ALUMNI`
- **Disciplines** — at least one (e.g. Karate, Jujitsu); progression tables only show discipline-assigned students
- **Locations** — one or more, with exactly one **primary (home) dojo** used for reporting and eligibility
- **Attachments** — documents (PDF, images, Word, Excel by default; limits in [Storage](../configuration/storage)). Attachment download and removal are scoped to the owning student record; adding one to a missing student is rejected.

## The list view

Search by name, email or phone, filter by status, location and discipline, and sort by name. Above the filters, one-click **segment chips** carry live counts and are stored in the URL (`?segment=active`, `trial`, `new`, `at-risk`) alongside the other filters:

- **All** — every student record.
- **Active** / **Trial** — students with that status.
- **New this month** — students whose joined date falls in the current calendar month, whatever their status.
- **At risk** — active students with no trained (present or late) attendance in the last 14 days; students who have never trained are measured from their joined date. This is the same rule used by the dashboard retention list.

Status summary pills in the table header show the current counts per student status. The table shows each student's home dojo, disciplines, 90-day attendance (when you have analytics access), current belt rank and joined date, with an explicit **Open** action and an Edit shortcut per row; the card view shows the same belt, attendance and discipline details. Use the **Rows / Cards** toggle to switch between the table and a visual card grid; the preference is remembered in a cookie. Open a student for the full record. The header shows status, an **Adult/Junior age badge** computed from the date of birth when one is recorded, and the student's locations and disciplines, with **Edit** as the primary action. Any medical alert (only for roles with `students:medical`) and an agreements alert for unsigned or re-sign-required documents sit above the record tabs on every view.

The record is split into URL deep-linkable tabs with live counts — **Overview**, **Attendance**, **Belts**, **Agreements**, **Incidents** (only with `incidents:view`) and **Notes** (`/students/<id>?tab=attendance`, etc.). Overview holds the profile and a recent-attendance snapshot (only with `attendance:view`); Attendance (only with `attendance:view`) has the 90-day attendance ring (also needs `analytics:view`), the most recent 10 attendance rows and the backfill sheet, with a **View sheet** link to the session (tab counts show the real total records, not the capped preview); Belts holds promotion history (only with `belts:view`); Agreements holds the compliance card (print form and paper signature sheet); Notes holds student notes and attachments. The sticky side rail shows memberships/invoices, per-discipline **belt progress** (only with `belts:view`; next rank and x / y trainings from the same rules as the progression table), household and portal context (the unexpired/expired portal magic-link state, independent of member accounts), member portal accounts and pending invites, locations, and health & medical (gated) — plus a **Report card** button in the header that downloads a branded PDF (rank per discipline, training summary, and balance when the viewer has `memberships:view`) for handing to parents.

## Bulk actions

With `students:edit`, the list gains checkboxes and a floating action bar for working in batches:

- **Set status** — move many students between trial/active/inactive/alumni at once
- **Assign discipline** — link a discipline to every selected student (existing links are kept)
- **Enroll in plan** — enroll the selection into a membership plan (requires `memberships:edit`)
- **Export selected** — download a CSV containing only the selected students (requires `students:view`)

Every action is audit-logged as one entry with the affected students; the bar reports what changed ("Set 2 students to Trial") and the selection clears on success.

## Adding students

The create and edit forms share one sectioned layout: **Basics & contact**, **Locations & disciplines**, **Guardian & household** (with distinct **Guardian name**, **Guardian email** and **Guardian phone** labels), and **Emergency contact & medical**, with a sticky record-summary rail (name, status, locations, disciplines and photo) and a sticky Cancel/Save footer. Required fields carry `*` markers (including **Primary (home) dojo \***), inline errors are announced and focus jumps to the first invalid field, and a failed save keeps everything you entered. On edit, an existing photo shows with **Replace photo** and a confirmed **Remove photo** action that persists on save; non-medical editors see the PHI protection callout once and stored medical fields are preserved untouched.

1. Click **Add student**.
2. Fill in identity, contacts, and address.
3. Pick the student's disciplines and locations (mark the primary dojo).
4. Choose an existing household or click **New household** to create one in a side sheet without leaving the form; the new household is added and selected locally without clearing anything you already entered, and blank guardian fields inherit its contact details.
5. Save — you land on the student's page with a confirmation toast. The summary rail explains what will happen next (portal link, plan enrollment, payment).

Bulk onboarding: see [Importing History](./importing-history) for the CSV import.

## Editing & lifecycle

- **Edit** any section from the student's page; the form shows an identity card (name, status, joined date), an **Unsaved changes** badge once you alter anything, and Cancel returns to the record without saving. Saving returns you there with the changes applied.
- **Removing a discipline with belt history** shows an inline warning on the edit form and requires an explicit confirmation checkbox before saving; existing belt history and promotions are preserved. Medical fields stay gated by `students:medical` — editors without it see a protection note and stored PHI is preserved untouched.
- **Status changes** reflect the lifecycle and reconcile the [trial pipeline](./trials) stage: setting a student to **Trial** starts/reopens an open trial stage, **Active** converts an open or lost trial (stamping converted time), and **Inactive**/**Alumni** closes an open trial as lost. Trial students created manually start at the New stage; active members without trial history stay outside the pipeline. Inactive students keep their history, alumni are graduated/past members.
- **Deleting** a student removes their photo and attachments from storage and is permanent; the deletion is audit-logged with the student's name snapshot only after it succeeds. Prefer `INACTIVE` for students who simply stop training.

::: tip Files are cleaned up
Deleting a student removes their photo and attachments from the storage backend — no orphans left behind. A scheduled sweep catches anything that slips through.
:::

## Households

**Households** (sidebar → People, under Students) groups siblings under one family contact (name, email, phone, and optional household notes). The page is visible with `students:view`; **New household** requires `students:view` plus `students:create` or `students:edit` (create-only staff create a bare household, while roster assignment requires `students:edit`). The header-mounted sheet stays stable after the first household is created, so the saved confirmation, **Done**, and permitted shortcuts remain usable instead of unmounting on refresh. **New household** and **Edit** both manage the student roster directly (existing students can be added or removed right in the sheet), alongside the household name, contact details and notes: add existing students or remove them to unassign them (student ids are validated before any write, the household and membership changes commit atomically in one transaction, `Student.householdId` is synced, and the change is audit-logged only on success). Assign a student to a household from their **Edit** form, or use **Add child** on a household card (requires `students:create`) to open the new-student form with that household preselected (`/students/new?householdId=...`); when you do, any **blank** guardian details are inherited from the household, so a new sibling picks up the family contact automatically. The student record shows the household and its other members. Deleting a household leaves the student records intact (they simply become unassigned). A live **Inheritance** panel explains that blank guardian fields inherit the household contact while per-student details override it; after saving, the sheet offers the permitted shortcuts — **Send portal link** (requires `students:edit`), **Add child** (requires `students:create`, prefilling `/students/new?householdId=...`), and a link to the household. New household creation and edits both keep the stay-open Done pattern.

Each household card summarises its members (status, belt rank and primary location), the shared outstanding balance across children (positive OPEN invoice balances; visible with `memberships:view`; invoices follow the student's current household assignment, so a student who moves households carries their invoice history to the new household), a consent badge for enabled documents × **active/trial** member signatures matching the compliance matrix (with a re-sign count when any member signed an older version), and — for users with a learning permission — the learner access state (accounts linked, invite pending, or not linked) plus the latest household portal magic-link expiry. Search by household, contact or student name and filter by portal state; both live in the URL (`?q=...&portalState=linked|pending|none`) and the portal-state filter/badges are hidden without a learning permission. **Send portal link** sends one login that shows **every child** in the family (switch between them in the portal). Family-level invoicing remains per student for now; balances are summarised only.

## CSV import & export

- **Export** — download the current filtered list as CSV (all fields, including address and disciplines). The header **Export CSV** action carries the active search, status, location, discipline and segment filters; **Export selected** in the bulk bar exports just the ticked students.
- **Import** — upload a CSV through the shared 3-step preview wizard to **create new students**; existing students are never updated (matching email or same name at the same location is flagged as a duplicate and skipped). Row-level errors are reported and previewed before anything is written. See [Importing History](./importing-history).

## Permissions

| Action | Permission |
|---|---|
| View students | `students:view` |
| Create (and CSV import) | `students:create` |
| Edit | `students:edit` |
| Delete | `students:delete` |
