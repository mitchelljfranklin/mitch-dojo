# Importing History

Migrating schools bring their history through **four CSV imports (students, attendance history, belt history, enrollments) plus the per-student backfill sheet**. All imports are **idempotent** — re-running them never duplicates records — and report row-level errors rather than guessing.

## Shared 3-step import wizard (students, attendance, belt history, enrollments)

All four CSV imports (`/students/import`, `/attendance/import`, `/belts/import`, `/memberships/import`) share one **Upload → Check preview → Import result** flow:

1. **Upload CSV** — choose a file (up to 1 MB, first row is a header, UTF-8 recommended) and optionally select the discipline (belt history). **Download template** gives a sample CSV for that import (the student template includes emergency-contact columns; the belt template documents `FirstName`/`LastName` alongside `Email`). Cross-links to the other permitted imports are shown below the wizard. **Back** from the preview keeps the selected file so it can be previewed again; choosing **Import another file** resets the wizard after a result.
2. **Validation preview** — nothing is written yet. The **Validation preview** heading introduces total rows plus **Valid / Errors / Duplicates** counts and a row table with localized row-level messages (row numbers match your CSV lines, header is row 1). Extra fields such as the belt-history discipline are locked while previewing so the preview always matches the file and settings that get committed. Duplicate rows (existing student email, re-imported blank-email students matching the same name at the same location, already-recorded attendance, existing belt on the same date, active enrollment) are marked and will be skipped; error rows are never partially written. Invalid student/guardian emails and invalid, rolled-over or locale-ambiguous birth dates (dates must be `YYYY-MM-DD`) are reported as row errors rather than silently dropped or shifted. Field lengths are capped too (names 120 characters, phone numbers 40, notes 4000, and course/plan/belt names 80); over-long values are reported as row errors. Blank enrollment start dates default to today, but non-blank invalid dates are reported as row errors. Confirm imports only the valid rows; the server re-validates the file again on commit (no trust in the preview payload). Attendance, belt-history, and enrollment commits are all-or-nothing: if an unexpected write failure occurs while committing valid rows, the whole batch is rolled back so nothing is partially imported and the file can be retried.
3. **Import result** — a structured summary reports **Created / Skipped / Duplicates / Failed** counts plus the first errors (each error includes its row number, and errors from rows beyond the on-screen preview slice are retained for the summary), and **Import another file** starts over without leaving the page.

## 1. Per-student backfill

For one-off gaps: on a student's page, use **Add past attendance**. Pick the course, date, and status — if the session doesn't exist yet it's created automatically (as a past session on the course's weekly slot).

## 2. Attendance CSV import

Bulk-import past attendance. Long format — one row per student per session:

```csv
Date,Course,Email,FirstName,LastName,Status
2024-02-05,Kids Karate,jane@example.com,Jane,Doe,PRESENT
2024-02-05,Kids Karate,,Sam,Carter,LATE
```

- **Course** must match an existing course name.
- **Student** is matched by **Email**, or by **FirstName + LastName** at the course's location when no email is given. Each row is one student; there is no semicolon-separated multi-student syntax, and an ambiguous name is reported as a row error.
- **Status** is `PRESENT`, `LATE`, `EXCUSED`, or `ABSENT` (blank defaults to `PRESENT`); an invalid status is a row error.
- Dates must be valid and not in the future.
- Missing past sessions are created automatically; already-recorded rows are skipped.
- Unknown courses or students, ambiguous matches (including duplicate course names across locations), and students not assigned to the course's location are reported as row errors - nothing is auto-created.

## 3. Belt history CSV import

Backfill earned belts, per discipline (the ladder must exist first). Columns: `Email, FirstName, LastName, Belt, AwardedAt, Notes` — identify the student by `Email`, or by `FirstName` + `LastName`:

- Creates backdated promotion records for each student.
- Same-day duplicates are skipped.
- Belts that don't exist on the discipline's ladder are row errors — create them first on the ladder page.

## 4. Enrollment CSV import

Bulk-enroll existing students into existing plans (`Memberships → Import`, requires `memberships:edit`). Columns: `Email, FirstName, LastName, Plan, StartDate` — see [Memberships & Payments → Importing enrollments](./memberships#importing-enrollments) for matching and duplicate rules. Enrollment import is all-or-nothing: if any valid row fails during commit, no enrollments are created and the file must be corrected and retried.

## Order of operations

1. Import/create **students** (CSV or one by one).
2. Create **disciplines and belt ladders**.
3. Create **courses** (they must exist for attendance import).
4. Import **attendance**.
5. Import **belt history**.
6. Import **enrollments** once plans exist.

Because eligibility counts all-time attendance, importing attendance before belts means every imported session immediately counts toward promotion thresholds.

## Exporting

Everything imports out again: students (full CSV incl. address and disciplines; **Export CSV** on the Students page, `/api/students/export`), attendance (**Export CSV** on the Attendance page, `/api/attendance/export` — columns `Date, Course, Email, FirstName, LastName, Status` matching the import format), and belt history (**Export CSV** on the Belts page, `/api/belts/export` — columns `Email, FirstName, LastName, Discipline, Belt, AwardedAt, Notes`) all have CSV exports for backup or migration. Exports require the matching view permission (`students:view`, `attendance:view`, `belts:view`).
