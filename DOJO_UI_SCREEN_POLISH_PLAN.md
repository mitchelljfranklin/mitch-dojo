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

---

## Part C — Final verification & delivery
- Multiple-agent peer review across UI/layout/interaction/workflow/i18n/RTL/
  permissions/tests; resolve all blockers/majors.
- Full gates: `npm run precheck`, `npm run test`, `npm run build`,
  `npm run test:e2e` on fresh `*test*` DB, `npm run docs:build`.
- Rebuild local Docker image + recreate container; verify health and live
  screens for end-user validation.
- Ensure `AGENTS.md` points to `STYLEGUIDE.md`; update docs/playbook/plan.
