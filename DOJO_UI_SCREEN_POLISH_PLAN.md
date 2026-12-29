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

### People group (`mockups/improvements/people.html`)
- [x] Students list - URL-backed All / Active / Trial / New this month / At risk
  segment chips with real counts, shared retention predicate, explicit Open row
  action, enriched cards, bulk Export selected and filtered CSV export.
- [x] Student detail - Adult/Junior age badge, medical/agreement safety alerts,
  deep-linkable tabs with counts (Overview / Attendance / Belts / Agreements /
  Incidents / Notes), sticky rail, per-discipline belt progress, real attendance
  totals/rate, attendance View sheet links, accurate portal/learner state.
- [x] Households - enriched member chips, shared outstanding balance, consent
  summary/badges, gated learner/portal access state, URL search + portal-state
  filter, Add child prefill, persisted household notes, inheritance callout and
  batched queries.
- [x] Trials pipeline - URL Board/List toggle, per-stage counts, enriched rows
  with booked class/guardian/last trained, derived follow-up-due callout,
  one-click Contacted/Lost/Reopen with audit; Convert sheet preserved.
- [x] Compliance matrix - every active/trial member x enabled agreement with
  version-aware cell chips, compliant/re-sign/unsigned stats, filters, CSV
  export, bulk Remind selected (shared dedupe + SMTP guard + audit) and shared
  paper-signature sheet.
- [x] Incidents list - summary stats, severity/location/search/status filters,
  occurrence time, Reported by column, CSV export and print.
- [x] Incident detail - print, structured read-only view with Edit toggle,
  separated injury/treatment block, required closing-note sheet with atomic
  close/reopen and audit timeline, location address and student link.
  Adds `Incident.closingNote` migration.
- [x] Trainers roster - readiness banner and attention filter scoped to active
  trainers/required active types, status/verification filters, Verification
  types link, phone/bio/linked email, per-type chips and direct Verifications
  action.
- [x] Trainer editor sheet - blocks submit while staff accounts load/fail with
  Retry, linked email, relative expiry text, explicit Add/Renew/Edit labels,
  retention copy and sticky footer.

### Admin programs & platform (`mockups/improvements/admin-programs.html`)
- [x] Membership settings - Billing/Tax/Front-door cards, live calendar-safe
  sample invoice preview, consequence callouts and Reset to saved.
- [x] Communications - grouped reminder cards, template links, timing hints and
  accessible inline recipient chips/validation.
- [x] Email templates - occasion picker + single editor, click-to-insert real
  token chips with visible target, live preview, saved-template sample send,
  reset defaults and dirty-switch guard.
- [x] Agreement documents - last-updated/signature counts (current vs re-sign),
  preview-by-default editor, version history with counts and conditional delete
  warning.
- [x] Verification types - sortable/table columns showing validity/order,
  help/record-behaviour card, sheet hints and accessible blocked-delete note.
- [x] Learning tree - health issues with targeted Fix links, grant-count badge
  and Preview action; new-page persistence preserved.
- [x] Learning editor - sticky save/dirty bar below app header, carded sections,
  unsaved indicator/leave guard, permissions callout; Markdown directives and
  renderer untouched.
- [x] Learning preview - batched preview roster, Why visible explanation, other
  state shortcuts, learner-shell preview with draft banner and inert nav links.
- [x] Email/SMTP - configured status/warning, port/encryption hints, Test
  delivery card + audited action, uses-email checklist and links.
- [x] Storage - provider cards, conditional fields, configured secret
  indicators, real file-rule settings wired to upload validation (safe
  extension/magic/MIME checks), test result per provider, status and migration
  warning.
- [x] Sign-in/SSO - real copyable callback URLs, provider on/off badges,
  provisioning/anti-lock-out callouts, one-time break-glass URL label.
- [x] Scheduling - status card, real job list, accurate GET `/api/cron/run`
  external trigger example, timezone callout.
- [x] Health - six checks (app, database, storage, email, scheduler, auth/secrets)
  with remediation links, safe diagnostics copy, refresh and deployment details;
  new `docs/configuration/health.md` + sidebar entry.
- [x] Audit log - expandable pretty-printed metadata, safe entity links and full
  audit action label coverage across catalogs.

### Management group (`mockups/improvements/management.html`)
- [x] Memberships & plans - real KPI strip (MRR, active members, paused holds,
  outstanding), inactive/delete states, next billing run and due-soon list.
- [x] Invoices list - URL status tabs/counts, overdue callout with named
  invoices, scoped CSV export, row/bulk payment and manual reminders with
  separate dedupe namespace, sticky selection.
- [x] Invoice detail - sticky rail, payment progress, qty/unit price, created-by,
  reminder action, overdue/next action and PAID/VOID guidance.
- [x] Email campaigns - 3-step composer, real recipient preview, live branded
  preview, token substitution (prototype-safe + escaped), draft status migration
  and queue flow, campaign detail/recipients view.
- [x] Email log - summary strip, status tabs/counts, expandable row detail,
  retry policy callout, explicit non-retryable reasons.
- [x] Admin home - `/admin` is now a permission-filtered searchable directory
  with setup checklist, health summary and recent activity; docs/AGENTS updated.
- [x] Admin General - booking copy editing shared with Appearance, live preview,
  dirty/sticky actions, help text and quick links.
- [x] Admin Appearance - brand colour round-trip, contrast hints, radius/width,
  logos, booking preview, width rules including locked `/learn`, dirty/sticky
  reset/save and confirmed reset-to-defaults.
- [x] Admin Locations - compact cards with inline check-in copy, read-only print
  QR page, explicit audited token generation/rotation, reactivate, closures card
  and validation/error mapping.
- [x] Admin Breaks - collapsible past breaks, badges and read-only impact
  preview; schema bounds + invalid-ID handling.
- [x] Admin Users - KPIs, status filter, You marker, self-disable/last-active
  admin guards (disabled admins excluded), role-aware callouts and action error
  feedback.
- [x] User editor - You badge, role/access/sign-in helper copy, sticky Done/Cancel
  and effective permission preview.
- [x] Admin Roles - descriptions, permission matrix search/select-all, truthful
  seeded-role callout and in-use delete blocking.

### Portals, public & auth (`mockups/improvements/portals.html`)
- [x] Member portal home - next-class card, needs-attention checklist, belt
  progress/next grading, phone-first layout and remembered last-viewed child.
- [x] Portal agreements - outstanding-first list, focused signing sheet,
  transactional version pinning, honest re-sign/history copy and PDFs.
- [x] Portal details & preferences - read-only record card, invoice totals/issue
  dates, reset, country labels, emergency-contact decision documented.
- [x] Learning home - dashboard strip around editable home, rank/continue/next
  class gating, visible locked-item explanations and constrained shell.
- [x] Learning content page - read time, access/rank context, richer locked
  state, prev/next navigation, video figure/figcaption; renderer/directives
  unchanged.
- [x] Learning schedule - cancelled sessions with ICS cancellation status,
  active-child context, actionable empty-scope guidance.
- [x] Learner auth & account - explicit password/magic-link modes, invite note,
  consistent InfoCallout feedback, account scope/password state/last sign-in.
- [x] Public trial booking - 3-step flow with real class cards (coach/spots/
  full state), privacy-safe receipt URL, success state + public ICS route,
  server revalidation and pending overlay.
- [x] QR check-in kiosk - live counts/time, optimistic pending lock, guarded
  two-minute undo, staff-mark protection (including races/inactive locations)
  and front-desk note.
- [x] Staff auth - unified shell/copy, visible break-glass notice, setup/reset
  password guidance and consistent callouts.
- [x] Profile & password - independent profile/password cards (current password
  required to change email), keyed wrapper, role/access and session cards,
  last sign-in from audit log and sign out.

### Create & edit flows (`mockups/improvements/flows.html`)
- [x] New/Edit student - sectioned cards, summary/identity rail, sticky footer,
  inline household sheet without losing form data, required markers, photo
  controls on edit, unsaved/Cancel path, discipline-history removal warning +
  server guard and PHI protection.
- [x] New/Edit class - duplicate slots, inline start/end warnings, real trainer
  overlap hints (active courses only), schedule check, live preview/roster
  counts, 14-day notice, sticky footer, zero-slot edits preserved and prefill.
- [x] New grading event sheet - eligible candidate preview, helper copy,
  explicit No location, zero-eligible guard/guidance; time field preserved.
- [x] Record promotion sheet - eligibility context, training breakdown,
  first-belt credit copy, required override reason recorded in audit metadata
  and what-happens copy.
- [x] Convert trial sheet - plan cards, start date/preview, plain conversion
  without billing permissions/plans, stable result summary until Done, accurate
  billing dates and structured outcome.
- [x] Enroll student sheet - plan cards, accurate recurring billing preview
  (branch fixed), overdue warning, hold/resume guidance and date validation.
- [x] Record payment sheet - balance strip, full/half/other exact-cent quick
  amounts, accessible segmented method radio group, bank-transfer reference
  required client+server (single + bulk), live status preview, recent payments
  and dynamic submit label.
- [x] New invoice sheet - searchable student Combobox, issue/due dates with
  tracking, editable multi-line items, copy from plan, live preview, field
  focus/errors, server tax/number/audit and optional plan.
- [x] New incident sheet - searchable student, accessible severity radio cards,
  highlighted medical toggle, reported-by, time semantics and stay-open Done.
- [x] Plan form sheet - type consequences, live preview, persisted Active
  toggle, inline errors and delete-blocked reason/count.
- [x] Household create/edit sheet - student roster add/remove with atomic
  transaction, permission/audit guards, inheritance preview, notes, post-save
  portal invite/Add child shortcuts and stable header sheet.
- [x] Shared 3-step CSV imports - Upload → Validation preview (no writes) →
  Results with server revalidation on confirm, row-numbered errors, templates,
  idempotent re-imports (blank-email match by name+location), invalid-date
  handling, locked extra fields, preserved file on Back and cross-links.
- [x] Small sheets & global Create menu - permission-aware Create menu +
  command palette (including New household + shortcuts), editable-surface
  safeguards, consistent sticky footers, ActionForm role sheet and destructive
  confirmations.

### Final review & verification record
- [x] Final concurrent peer reviews (mock-up alignment, correctness/security,
  tests/docs/i18n, UI/accessibility) and resolution of all findings.
  Follow-up fixes landed for grading outcomes, campaign delivery claims,
  trial conversion, enrollment import summaries, enrollment billing preview,
  student photo submission, settings/form duplicate feedback, and selector/
  timing/rate-limit isolation in the Playwright suite.
- [x] Translation pass for new locale keys (machine-assisted, pending native
  review). All 12 catalogs include the round-two keys, including shared
  location QR labels.
- [x] Full gates on fresh test database (2026-12-27, fresh `mitch_dojo_test`
  created, `prisma migrate deploy` + `prisma db seed`): `npm run precheck`
  passed (0 errors), `npm run test` passed (180 files / 1060 tests passed,
  1 file / 5 tests skipped), `npm run build` passed, `npm run docs:build`
  passed, and `npm run test:e2e` passed (100 tests across chromium +
  sso-serial). Remaining human follow-up: native review of machine-assisted
  locale strings.
- [x] Post-delivery learner-shell refinement (2026-12-28): shared
  `LearnerHeader` across Learning portal, Member portal and Your account with
  active-page indication and header-level sign-out; fixed shells at
  `max-w-6xl` (learning, locked constrained), `max-w-5xl` (member portal) and
  `max-w-4xl` (account). Peer-reviewed with findings resolved; precheck, unit/
  integration tests, build, docs build and E2E re-verified.
- [x] Learning-module improvement programme (2026-12-29): seven review-gated
  batches, each peer-reviewed with findings resolved — setup checklist;
  Learners tab/access overview; deliberate invite sheet with recipient choice
  and copy-link fallback; preview-saved hint + version history with validated
  restore (new `LearningPageRevision` migration, keep 50); Schedule option
  polish; learner resume cookie, `/learn/search` (reserved slug migration),
  and shared-AST TOC; grant-picker email/discipline subtitle and schedule
  readiness warning. Final comprehensive peer review found no blockers/high
  issues; its findings were fixed (portal sign-out clears the resume cookie,
  mobile nav closes on search, restore/pruning/sign-out/permission tests,
  permission and feature docs, restore-order note, stale comment/mock).
  Precheck, full unit + integration tests on a fresh test database, build,
  docs build and full E2E suite passed; all 12 locale catalogs updated
  (machine-assisted, pending native review).
- [x] Post-release learning feedback round (2026-12-29): four review-gated
  batches, each peer-reviewed with findings resolved — save dirty-state race
  and in-flight edit preservation, Add-child scroll/focus, sticky editor
  toolbar, four-level tree, collapsed persisted groups with Edit/View actions,
  learning content enable/disable toggle (Admin → General) with standalone
  `/portal/sign-in` and portal-neutral wording, check-in standard/kiosk
  styling refresh, admin always full width, SSO provider-selector pattern,
  and audit entity labels/links. Final comprehensive peer review findings
  resolved (audit resolver coverage for all linked entity types, duplicate
  query-param safety, ICU plural/message fixes, neutral copy/docs, portal
  sign-out return path and magic-link next, serial E2E settings project).
  Fresh-DB gates: `npm run precheck`, `npm run test` (194 files / 1142 tests
  passed, 5 skipped), `npm run build`, `npm run docs:build`, and
  `npm run test:e2e` (108 tests across chromium, settings-serial and
  sso-serial) all passed.
