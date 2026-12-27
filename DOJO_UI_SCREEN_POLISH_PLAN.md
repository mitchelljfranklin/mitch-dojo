# Mitch-Dojo Mock-up Realisation & Screen Polish Plan

**Date:** 2026-12-27
**Reference:** `STYLEGUIDE.md` (styling standard), `DOJO_UI_POLISH_PLAYBOOK.md`
(design contract), `mockups/index.html` (collated audit + four target mock-ups).

Work proceeds in review-gated pieces: implement a piece, peer-review it for
completeness/correctness, fix findings, verify gates, commit, then move to the
next piece.

---

## Part A — Turn the four mock-ups into real screens

### A1. Dashboard & daily operations (`mockups/ui-review-dashboard.html`)
**Status:** Done — realised, peer-reviewed PASS, committed (`1969989`).
**Current:** stat grid + overdue list/getting-started; no header actions,
today's classes, needs-attention queue, trial follow-ups, quick actions,
attendance health, upcoming gradings or recent activity.

**Changes:**
- Real data helpers: `listUpcomingGradingEvents` (gradings), attendance
  status breakdown (reports), active-students-joined-this-month count
  (students), session `disciplineName` (sessions).
- Full/restricted role header actions (Schedule, New student) with icons.
- 5-card real stat grid with computed notes (joined this month, follow-ups
  needed, disciplines today, oldest overdue, 90-day window).
- Two-column workspace: main (Today's classes with real session counts + Mark
  attendance, Needs attention with overdue invoices/open incidents/failed
  emails, Trial follow-ups with stage badges + real Convert sheet) and side rail
  (permission-gated Quick actions, Attendance health ring/progress/stacked
  semantic status breakdown, Upcoming gradings, Recent activity from audit log).
- Remove scaffold-first getting-started card except empty-state fallback;
  loading skeleton aligned.
- Tests for new data helpers; peer review; i18n keys in all 12 catalogs.

### A2. Students list & student detail (`mockups/ui-review-students.html`)
**Status:** Done — realised, peer-reviewed PASS (fixes verified).
**Current:** list has filters/table/bulk actions; no discipline filter, status
summary, view toggle or card view; detail order differs from mock-up (profile in
rail vs main; attendance/belt placement).

**Changes:**
- Data layer: discipline filter on `listStudents`; status counts helper; tests.
- List: Search/Status/Location/Discipline filters + Rows/Cards view toggle
  (cookie), status summary badges in table header, card view for the same
  filters/sort/actions, preserved URL params/e2e.
- Detail: PageHeader actions (already), align two-column layout: main Profile,
  Attendance (with ScoreRing visual), Agreements, Incidents, Notes,
  Attachments; side rail Learning access, Membership, Belt progression,
  Household, Locations, Medical; permission gates preserved; mobile order
  natural.

### A3. Session attendance & weekly schedule (`mockups/ui-review-attendance.html`)
**Status:** Done — realised, peer-reviewed PASS (fixes verified); segmented
roster sends only explicit marks, rail labelled as saved attendance.
**Current:** session page has roster form + date fact card; roster uses select
dropdowns; no live counts or session attendance health ring; weekly schedule has
day cards but no schedule actions card.

**Changes:**
- Session page: two-column roster main column with labelled segmented status
  controls (Present/Late/Excused/Absent) + hidden inputs preserving form/e2e
  submission, live Present/Late/Excused/Absent counts, Mark all present, Save
  attendance; side rail session summary, attendance health ring/bar (trained /
  roster), session details and permitted actions.
- Update attendance e2e to interact with segmented status buttons.
- Weekly schedule: polish day cards (dir auto, focus), add real Schedule
  actions card (New class, View courses, Attendance) when permitted; loading
  state.

### A4. Admin appearance & users/roles (`mockups/ui-review-admin.html`)
**Status:** Done — realised, peer-reviewed PASS (two rounds: reset persistence,
light/dark preview, inert preview controls, break-glass panel, admin-access
builder + component render tests, reset integration test).
**Current:** appearance is a single long form; no live preview, width cards or
reset action; users/roles are separate pages without shared tabs; users manager
is a list rather than a table; break-glass lives on Sign-in & SSO.

**Changes:**
- Appearance: header Reset to defaults (confirmed, persists schema defaults)
  + Save changes; two-column workspace with Branding (logos, colours, radius),
  Layout width (three radio cards Constrained/Wide/Full with descriptions saved
  via `pageWidth`), Email logo variant cards, Booking copy; right rail Live
  brand preview (updates with selected colours/radius/width/logo; semantic
  badges/scores) + Page width rules. Preserve all field names, hidden inputs,
  logo confirm `onConfirm` semantics, page-width round-trip.
- Users/roles/audit: shared section tabs (Staff users / Roles / Audit log)
  with counts where permitted; users table/list aligned to mock-up; destructive
  break-glass remains in Sign-in & SSO with warning section (linked from users
  tab/security context). Preserve all SSO/OAuth/session fields and e2e labels.

---

## Part B — Full screen, workflow & creation-flow review

After Part A, review every route/flow with the new standard (including
create/new/edit/import/reports/admin/public/learner) and record findings here
before fixing each area. Areas to audit:

1. Create/edit/import screens and sheets (Students, Courses, Classes import,
   Attendance backfill/import, Belts discipline/ladder/grading/import,
   Memberships plans/import/invoice/payment, Trainers/verifications, Incidents,
   Admin forms, Profile, Auth).
2. Reports & Analytics (charts, exports, tables, responsive, permissions).
3. Remaining list/detail screens (Trials, Trainers, Incidents, Compliance,
   Memberships/invoices, Belts/gradings, Admin secondary pages).
4. Public / auth / portal / learner screens (booking, check-in, portal,
   `/learn`) preserving locked decisions.
5. Cross-cutting interaction/accessibility/RTL/i18n/loading/error/empty states.

**Per-area gate:** implement → peer review (completeness/correctness) → fix →
typecheck/lint/format/unit/build → targeted e2e → commit.

### Part B implementation status (first polish batch)
Three read-only audits covered create/edit/import, reports/remaining screens,
and public/auth/learner/cross-cutting. Implemented and verified with
`npm run precheck`, `npm run test`, `npm run build`:
- Form correctness: sheet `useActionState` owners moved into inner keyed forms
  with Done/close reset; state-fed forms converted to `ActionForm`; inline
  validation/status messages added where missing; destructive transitions
  (course session cancel, grading close, QR regenerate, student photo removal)
  now confirm; pending states/icons standardized.
- Learning admin: detail/preview now use Breadcrumbs + PageHeader (one h1,
  localized metadata, hidden unavailable actions); editor/tree/forms use shared
  controls, logical indentation, icons, InfoCallout and empty-state actions.
- Reports/Analytics: Print action, embedded table frames, dir auto, accessible
  chart data tables, localized revenue months; calendar-date helper fixes UTC
  boundary bugs (attendance/course/grading/progress/incident dates).
- Public/auth/portal/learner: root Toaster, portal status tones/UTC due dates/
  labelled downloads, single auth h1 + BrandMark shell, route error/loading
  boundaries, kiosk checked-in labels + kiosk-preserving redirects, booking
  single spinner, shared Link/focus rings, learn nav `aria-current`.
- Lists/forms: invoices filter labels + first-run vs filtered empty states and
  db-layer filter options, trainers/locations/progress/learning empty actions,
  verification delete hidden with records, trainer verification retry,
  student create/update photo validation before DB writes.
- Follow-up verification fixes: student photo confirm no longer submits the
  form; `ActionForm` forwards refs and forms reset uncontrolled fields/secrets
  on success (preserving values on errors); agreement add-form remounts on a
  reset token; pause-enrollment uses stateful feedback + Done; portal forms use
  `ActionForm` and label-in-name aria labels; all date-only membership inputs
  write UTC-midnight calendar dates (shared `lib/calendar-date.ts` helpers cover
  portal due dates, attendance/course filters, grading/promotion defaults).
- Verification result: all three area auditors returned PASS after follow-up
  fixes (no remaining High findings).
- Follow-up batches resolved the previously deferred low/medium items (each
  batch implemented, gated and independently peer-reviewed):
  - Batch 1: URL-synced filters (`useUrlFilters` + pure `url-filter-state`
    sync helpers/tests; `SearchInput` reuses the hook), raw URL id/action
    validation across list filters + audit export, hidden filter preservation.
  - Batch 2: focus return across manager/list sheets and the mobile sidebar
    (`useSheetTriggerFocus`, `useActionSheet`), Done/close edge cases and the
    style-guide sheet showcase.
  - Batch 3: full `FormField` migration of learning editor fields with logical
    section headings and preserved video callout ordering.
  - Batch 4: translated CSV import Zod messages, trainer linked-account
    loading/error UX with safe save behaviour, localized global-error boundary
    (catalog-locked map + tests), translated admin placeholder examples,
    removal of unused `PendingLink`, and endpoint e2e coverage for URL filter
    sync and manager sheet focus return.
- Remaining human follow-up (not code): native review of the machine-assisted
  locale strings in `messages/`; automated key parity, ICU checks and
  global-error catalog sync tests pass.

---

## Part C — Final verification & delivery
- Multiple-agent peer review across UI/layout/interaction/workflow/i18n/RTL/
  permissions/tests; resolve all blockers/majors.
- Full gates: `npm run precheck`, `npm run test`, `npm run build`,
  `npm run test:e2e` on fresh `*test*` DB, `npm run docs:build`.
- Rebuild local Docker image + recreate container; verify health and live
  screens for end-user validation.
- Ensure `AGENTS.md` points to `STYLEGUIDE.md`; update docs/playbook/plan.

### Final review resolution record
Three independent final reviewers covered UI/a11y/i18n/RTL, workflows/data/
security/tests, and remaining surfaces. Resolved before delivery:
- Fixed server→client boundary on the learning preview picker (client
  `PreviewStudentForm`), UTC-midnight analytics/PDF/enrollment/reminder/belt
  date handling, billing-cycle/course horizon double-normalization, and PDF
  overdue checks; added targeted tests and re-ran integration/e2e suites.
- Fixed student photo removal semantics (state-driven hidden input, no
  accidental submit), password resets after success, bulk invoice selection
  cleanup, campaign audience reset, and per-action student bulk feedback.
- Added audit CSV export route (`/api/v1/audit`), removed PHI from non-medical
  editor props, made system-role names read-only (validated), fixed SSO
  anti-lock-out secret guard and introduced `ActionForm` on SSO/sign-in forms.
- Restricted email-log retry to supported types, added trainer verification
  document download route + removal feedback, hardened learning uploads
  (draft/manage authorization, magic-byte validation, nosniff, cleanup against
  saved + submitted bodies), blocked closed/demoted grading mutations, and
  validated booking sessions server-side (location/discipline/future/slot).
- Fixed list pager submit defaults, learner next allowlist, incident filtered
  empty + date displays, portal unique-email error, and DOM-order overrides.
- Follow-up low/medium polish landed in controlled batches (URL-synced client
  filters, raw ID validation, manager/list sheet focus return, learning FormField
  migration, translated CSV import errors, trainer linked-account loading/error
  UX, localized global-error boundary, translated admin placeholders). Only
  human native review of machine-assisted locale strings remains.
- Added `prisma/seed-demo.ts` (`npm run db:seed:demo`) for a rich, idempotent
  demo dataset against a guarded `*test*` database, documented in
  `docs/advanced/demo-seed.md`.

---

## Part C - Round-two screen improvement mock-ups

Source of truth: `mockups/improvements/*.html`. Implemented screen by screen
with real data/actions, i18n keys in all 12 catalogs, tests, docs and separate
commits.

### Operations group (`mockups/improvements/operations.html`)
- [x] Dashboard - overdue KPI total balance, session roster progress/eligible
  count, cancelled break name, Log incident + New trial quick actions, global
  Create menu + command-palette create actions, grading progress bar.
- [x] Analytics - URL range presets (30d/90d/12m), location filter applied to
  all data, aligned KPIs with definitions/deltas, at-risk next actions,
  real-data insight callout and scoped CSV export + print.
- [x] Reports - URL tabs with counts, window/location filters passed to CSV
  routes, visible window + last-updated stamp, print-hidden chrome, revenue
  outstanding card, celebration location/guardian info and guarded
  birthday-wishes action (birthday template, dedupe, audit).
- [x] Weekly schedule - URL week navigator (Prev/Today/Next, Monday start),
  location/trainer/discipline filters, mobile vertical agenda, rich slot cards
  (trial-bookable, capacity, cancelled break reason), today highlight, week
  summary, trainer conflict flags, permission-gated Add class here prefill.
- [x] Classes list - cookie-persisted cards/table toggle, discipline, cadence,
  next session, trial-bookable, eligible roster count and permission-gated
  quick actions in both views with URL filters/sort/pagination preserved.
- [x] Class detail - header cadence + Add training slot, upcoming session
  eligible roster/progress/primary Mark attendance/break reason/All sessions,
  weekly slot location/bookable/capacity/edit, schedule-health callout, roster
  snapshot rail and trainer/location cards.
- [x] Attendance browser - URL date presets (Today/This week/Last 4
  weeks/Next 7 days), needs-marking banner + filter, marked/eligible roster
  progress, primary Mark attendance, cancelled break name + View break,
  ensureUpcomingSessions and courseId deep link from class detail.
- [x] Session attendance workspace - sticky live summary rail with notes +
  unsaved indicator, roster search, explicit Manual/QR source tags, helper copy
  + check-in link, optional `ClassSession.notes` schema/migration/action/PDF.
- [x] Belts & gradings - overview stats strip, discipline cards with belt colour
  chain/counts/next grading + ladder/progress/gradings links, upcoming gradings
  rail, eligibility snapshot/close-to-eligible list.
- [x] Discipline detail - URL tabs Ladder/Progress/Gradings with counts and
  legacy /gradings redirect, header eligible/active counts, sticky-column
  progress table, cumulative-rule copy, safe Add to grading action
  (zod+audit+eligibility recheck), Promote sheet preserved.
- [x] Grading event detail - candidate readiness (current/target belt,
  trainings vs requirement, starting credit), event summary/details with
  created by and optional `GradingEvent.time` migration, bulk absent, pending
  close guard with inline error, invite sent/failed status + truthful dedupe +
  retry (supported type only), branded candidate-list PDF and promotion
  certificates; Promote/Absent/Reset preserved.
