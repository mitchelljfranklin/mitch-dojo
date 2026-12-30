# Mitch‑Dojo — Architecture Solution Design Document

> **Version:** 0.3.0-rc.7 (Phase 11b)
> **Last Updated:** November 2026
> **Audience:** Engineering, Security, Operations
> **Status:** Approved

---

## 1. Executive Summary

**Mitch‑Dojo** is an open-source (AGPL-3.0), self-hosted, single-dojo
management platform for martial arts schools. It is designed around three
principles:

- **Simple and easy to manage** — fewer, well-connected screens; everything
  configurable in-app
- **Self-contained** — single Docker Compose stack (or a single container in
  lite mode)
- **Security-first** — CSP nonce, bcrypt, AES-256-GCM secrets, RBAC on every
  action

## 2. Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0 | Scaffold: auth, RBAC, settings, audit, scheduler, storage, email, dual-mode DB, Docker, CI, docs | Done |
| 1 | **Students & locations**: Location CRUD + student↔location assignment (multi-location, primary/home dojo), student CRUD, search, CSV import/export, photo + attachments | Done |
| 2 | **Classes & schedule**: Trainer roster (optional User account link), courses (required locationId — one location per class), recurring weekly training times, generated sessions, weekly timetable view | Done |
| 3 | **Attendance & QR check-in**: session attendance sheets (Present/Late/Excused/Absent), bulk mark-all, session notes, public per-location QR check-in pages (no-login, explicit revocable token, kiosk undo + staff-mark protection), attendance browser with presets and needs-marking filter, student attendance history | Done |
| 4 | **Belts & gradings**: per-discipline belt ladders, student promotion history (denormalised), cumulative attendance-based eligibility with instructor override | Done |
| 5 | **Historical attendance & belt-history import**: per-student backfill sheet, attendance CSV import (creates missing past sessions, idempotent), belt-history CSV import (belts must exist first) | Done |
| 5b | **Disciplines & global belt ranks**: Discipline entity, belt ladders per discipline (not per course), student rank global across all locations teaching that discipline, cumulative eligibility counts all courses of the discipline combined | Done |
| 6 | Memberships & payments: plan builder, enrollments, invoices + manual payments, overdue tracking | Done |
| 7 | **Communication**: scheduler-driven reminders (class / payment / birthday / trial follow-up / agreement / verification expiry) with editable templates and toggles in Admin, bulk campaigns with saved drafts, student→guardian recipient fallback, once-per-period dedup via NotificationLog | Done |
| 8 | **Analytics**: dedicated page — overview counters, weekly attendance trend with location filter, monthly recorded-revenue chart, at-risk retention list, members per location. Invoices may carry an optional location for per-location revenue; recurring invoices stay school-wide and count only towards "All locations" | Done |
| 9 | **Trials & leads**: dedicated trial pipeline (New → Contacted → First class → Converted/Lost) with stage actions and conversion stats; open public `/book` page (rate-limited, honeypot) that creates a TRIAL student with a chosen class; scheduler trial follow-up emails with editable template | Done |
| 10 | **Member portal**: staff-emailed magic links (hashed tokens, 30-day expiry, student → guardian fallback) and standalone member-account sign-in at `/portal/sign-in`; `/portal` uses six URL-backed tabs (Overview, Classes, Progress, Billing, Documents, Details) for progress/belts, upcoming classes, recent attendance, invoices/balance, digital agreement signing and self-service contact details; expired-token cron pruning | Done |
| 11 | **White-label**: organization name across public/member surfaces, login, staff UI, PDFs, and email tokens; light/dark logos with an email logo choice; runtime primary/secondary colours, radius, content width, and booking copy in Admin → Appearance; email From identity under Admin → Email | Done |
| 11b | **Student address details**: structured address (line/city/postcode) on the student record, form, detail view, and CSV import/export; saving an edit returns to the student's display page with a flash toast | Done |
| — | **Admin area**: sidebar regrouping (Overview/Operations/People/Management) and the settings area restructured into 20 sections across 7 groups (Workspace, Storage, Programs, Email, Locations, Access & security, Platform) at `/admin/*` with a `/settings` compatibility shim | Done |
| 11c | **SSO + break glass** (ported from mitch-risk): Microsoft Entra ID / Google / generic OIDC sign-in with DB-backed encrypted client secrets, email-match linking, JIT provisioning with a default role, allowed-domain restriction, SSO-only mode with anti-lock-out, and single-use break-glass recovery URLs (valid until consumed by a successful SSO-only local sign-in or replaced; legacy 24h expiry honored; bcrypt-hashed, rate-limited) | Done |
| 11d | **Compliance**: permission-gated health & medical PHI, school-managed versioned agreements (add/rename/disable/delete, versioned from v0), Markdown-rendered printable agreement PDF (signed downloads reproduce the signed version), member-portal digital signing (confirm + typed name) and staff-recorded paper fallback | Done |
| 11e | **Learning portal**: invite-only member accounts (password, SSO, magic-link sign-in), student and guardian/household links, a separate learner Auth.js session, portal access for accounts and legacy links, standalone `/portal/sign-in`, a General settings switch that disables curriculum content while preserving member accounts/portal access, `learning:*` permissions and invitations from student/household records; a managed page tree/menu (maximum four levels) with draft/publish, Markdown images, unlisted YouTube video (page-level or inline), per-student access grants, unused-image cleanup and menu-health checks, and any-of discipline/rank gating (locked links + hidden pages); a derived class schedule page (weekly timetable, upcoming sessions, `.ics` download) filtered by the learner's disciplines and locations | Done |
| 12 | Stripe/SEPA/PayPal gateways, REST API + Swagger | Planned |

Out of scope (explicitly): SMS/WhatsApp marketing, funnel/landing-page
builders, POS storefront, project management, kiosk apps, native mobile apps.

## 2.1 Multi-location model

The tenant is the **school** (e.g. "Hino Tori Karate"); `Location` rows are
its **dojo sites**. Semantics locked in at Phase 1:

- **Locations are organisational, not an access boundary.** All staff see all
  locations; locations exist to filter views and group data. Per-location
  access isolation is explicitly out of scope.
- **Students train at one or more locations** (`StudentLocation` M:N), with a
  designated **primary (home) dojo** (`isPrimary` — exactly one per student,
  enforced in the data layer) used for reporting and eligibility.
- **Students train one or more disciplines** (`StudentDiscipline` M:N,
  required — at least one). Only discipline-assigned students appear in that
  discipline's progression table; the migration backfilled links from belt
  history and attendance.
- **Every class belongs to exactly one location** (required `locationId` on
  `Course`/`TrainingTime`).
- Deletion safety: a location with assigned students cannot be deleted —
  deactivate it instead; hard delete only when unreferenced.

## 2.2 Disciplines & belt ranks (Phase 5b)

A school may teach **multiple disciplines** (e.g. Karate, Jujitsu), each with
its own belt ladder and grading criteria.

- **`Discipline`** entity: name, active flag. Each discipline owns its belt
  ladder (`BeltRangeEntry.disciplineId`).
- **`Course.disciplineId`** (required): every course teaches one discipline.
  A discipline taught at multiple locations = one course per location, each
  with its own schedule/attendance.
- **Student rank is per discipline, global across all locations.** A student
  promoted to Yellow (Karate) at location A is Yellow at every location
  teaching Karate. Promote from any course's progression page — the rank
  updates globally for that discipline.
- **Eligibility is cumulative across all courses of the discipline.** A
  student training Karate at location A (Tuesdays) and location B (Thursdays)
  counts ALL trained sessions on both courses toward their Karate rank.
- A student in **two disciplines** has separate Karate and Jujitsu ranks.
  Karate attendance does not count toward the Jujitsu ladder, and vice versa.
- **Belt ladders are managed on the belts page** (`/belts/[disciplineId]`),
  not in Settings. "Load standard range" was removed — courses use their
  discipline's ladder directly.
- Belt entries that have been awarded cannot be deleted; history rows
  denormalise name/colour so they stay readable through reorganisations.
- Disciplines with courses cannot be deleted (reassign courses first).

## 3. Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Runtime | Node.js | 22.23.5+ / 24.22.1+ / 26.12.1+ | Application runtime |
| Framework | Next.js | 16 (App Router) | Full-stack server + client |
| Language | TypeScript | ^6 (strict) | Type safety |
| Database | PostgreSQL | 17 server / 18 embedded (PGlite 0.5) | Relational persistence |
| ORM | Prisma | ^7 | Typed DB access + migrations |
| Auth | Auth.js (NextAuth v5) | ^5 | JWT sessions, credentials provider |
| UI | Tailwind CSS 4 + shadcn/ui | — | Design tokens, accessible primitives |
| i18n | next-intl | ^4 | Cookie-based locale (12 languages) |
| Charts | recharts | ^3 | Dashboard and analytics charts |
| Email | Nodemailer + React Email | — | SMTP delivery, templates, campaigns |
| PDF | @react-pdf/renderer | ^4 | Invoices, report cards, attendance sheets, agreements, grading candidate lists/certificates |
| Tests | Vitest + Playwright | — | Unit/integration + e2e |
| Deploy | Docker Compose | — | Self-hosted app (+ DB) |

## 4. Dual-mode database (the defining infrastructure decision)

One schema, one migration set, two connection modes:

```
DATABASE_PROVIDER=postgres
  └─ @prisma/adapter-pg → DATABASE_URL (PostgreSQL 17 server)
                          prisma migrate deploy manages schema

DATABASE_PROVIDER=pglite
  └─ @electric-sql/pglite (embedded PostgreSQL 18) at DATABASE_DIR
     via pglite-prisma-adapter
     scripts/migrate-pglite.mjs applies the same prisma/migrations/*.sql
     with a checksum ledger table (_mitch_dojo_migrations)
```

Why: PGlite runs **real Postgres semantics** (enums, Json, scalar arrays), so
the schema and DDL never fork between modes. The deployment choice becomes a
single environment variable. Constraints and mitigations:

| Constraint | Mitigation |
|---|---|
| `prisma migrate dev/deploy` cannot drive PGlite | Author migrations against docker Postgres; consume via `scripts/migrate-pglite.mjs` |
| Single connection, serialized queries | Acceptable for a single dojo; no parallel-heavy raw SQL |
| No TCP access to the DB in lite mode | pgAdmin/BI tools unavailable; backups are stop-copy-start of `DATABASE_DIR` |
| Community adapter maturity | Pin versions; CI runs the lite path twice to prove idempotency |
| WASM asset resolution in the standalone build | `serverExternalPackages` externalises PGlite in `next.config.ts` |
| PGlite does not create missing directories | `lib/prisma.ts` and seed call `mkdirSync(recursive)` before opening |
| PGlite major upgrades cannot open the previous data directory (0.4 also moved the app DB from `template1` to `postgres`; 0.5 ships PostgreSQL 18) | The boot gate (`scripts/pglite-engine.mjs`) refuses a mismatched engine; `PGLITE_AUTO_MIGRATE=pg18` runs a guarded dump/restore (legacy 0.4.6 reader → PG18) with verification, backup and a stay-down failure marker. Runtime is PostgreSQL 18 for lite; server mode remains 17, so migrations stay 17-compatible. |

## 5. Data Model

```
Role ──< User ──< AuditLog
              ├─< PasswordResetToken
              ├─< SsoIdentity (provider + providerId unique; JIT-provisioned
              │    users carry an empty passwordHash)
              ├─< NotificationLog (sentBy, SetNull)
              ├─< Attendance (markedBy, SetNull)
              └─< StudentBelt (awardedBy, SetNull)

Trainer (0..1 User link) ──< Course

Discipline ──< BeltRangeEntry (ladder per discipline)
Discipline ──< Course (required disciplineId)
Course ──< TrainingTime (weekly recurring slot)
Course ──< ClassSession (generated; location denormalised at generation time;
           optional notes; cancelledByBreakId links calendar-break cancellations)
Location ──< Course ──< ClassSession ──< Attendance >── Student
Location ──< StudentLocation >── Student
Location ──< CalendarBreak (optional locationId null = all locations)

Discipline ──< GradingEvent (date, optional time, optional location, notes,
  OPEN/CLOSED) ──< GradingEventStudent >── Student (outcome PENDING/PROMOTED/ABSENT;
  targetBeltRangeEntry)
EmailCampaign (CampaignStatus QUEUED/SENDING/SENT/DRAFT; recipients Json,
  updated per-recipient status)
Incident (occurredAt date/time, severity, status OPEN/CLOSED, closingNote,
  closedAt, optional student/location)
TrainerVerification (school-defined expiry type, optional documentKey)

Discipline ──< BeltRangeEntry ──< StudentBelt >── Student
  (beltRangeEntryId FK, beltName/colourHex denormalised;
   rank is per discipline, global across all locations teaching it)

Student (photoKey, structured address, status TRIAL/ACTIVE/INACTIVE/ALUMNI,
         trialStage, guardian, emergency contact)
Attachment (polymorphic entityType/entityId — "Student" documents)

MembershipPlan ──< MembershipEnrollment >── Student
MembershipEnrollment ──< Invoice (optional locationId for per-location revenue)
Invoice ──< Payment (manual recording)
PortalToken >── Student (hashed magic-link tokens, 30-day expiry)

AgreementDocument (school-managed agreements, versioned from v0; enabled
  flag hides a document from members without deleting it)
AgreementVersion ──> AgreementDocument (immutable version history)
AgreementDocument ──< StudentAgreement >── Student
  (one signature per student per document, binding the version signed;
   method PORTAL/STAFF)
Student carries free-text PHI (medicalMedications/Conditions/Injuries)
  gated by the students:medical permission

LearnerAccount ──< LearnerAccountStudent >── Student
LearnerAccount ──< LearnerAccountHousehold >── Household
LearnerAccount ──< LearnerSsoIdentity
LearnerAccount ──< LearnerSignInToken / LearnerPasswordResetToken
LearnerInvite (hashed, single-use; student or household scope)
LearningPage (self-referencing tree; optional unlisted `videoId`)
  ──< LearningPageRule >── Discipline
                       └──> BeltRangeEntry
LearningPage ──< LearningAsset (private storage key)
LearningPage ──< LearningPageStudentAccess >── Student
LearningPage ──< LearningPageRevision (immutable JSON content snapshot, retained 50)
```

### Learning portal (Phases 1–3)

Learner identities are a separate auth domain from staff: `LearnerAccount`
rows hold an optional `passwordHash` (SSO-only accounts have none), link to
one or more students directly or through a household, and authenticate through
a second Auth.js instance at `/api/learner-auth` with its own cookie names.
Accounts are invite-only (hashed, single-use invites with 14-day expiry);
SSO links only when the verified IdP email matches an existing account or a
pending invite, and never auto-provisions unknown emails. Magic-link (15 min)
and password-reset (60 min) tokens are hashed at rest and consumed atomically.
Disabling an account is re-checked on every request.

The learning page tree is the menu and is capped at four levels
(`LEARNING_MAX_TREE_DEPTH`). Each `LearningPage` is a group heading, a
content page (flat `/learn/<slug>`) or the single system schedule page
(`/learn/schedule`). Rules are any-of `(discipline, minimum belt)` pairs and
inherit down the tree: a page with no rules is open to every signed-in learner;
a learner who trains a listed discipline but lacks the rank sees a locked menu
entry and a gate; a learner who trains none of the disciplines (or whose page
or ancestor is a draft) gets a generic 404 with no title or body leak. Rule
foreign keys are restrictive so deleting a ladder entry cannot silently widen
access. A page can also grant access to named students ahead of their rank
(`LearningPageStudentAccess`), while parent-page and draft rules still apply.
Images live in `LearningAsset`, are page-scoped and served only through an
authenticated route; MDXEditor's HTML image markup is sanitized and rendered,
unused uploads can be cleaned from the editor, and the orphan sweep treats
their storage keys as live. Content may embed unlisted YouTube videos
(`videoId` above the body, or a standalone YouTube link anywhere in the body;
privacy-enhanced `youtube-nocookie.com`; self-hosted media is unsupported) and
CSP allows only that frame origin. Each save records a `LearningPageRevision` snapshot (content, rules, grants)
and the editor can restore an earlier snapshot as a new validated version while
keeping the current 50 versions. The admin tree reports structural health
warnings (draft parents, empty groups, over-deep nesting, duplicate schedule
pages, a missing home page, broken rules, and a published schedule with no
active/trial student linked to both a discipline and a location). Learners can
search visible unlocked lessons (`/learn/search`), resume the last viewed
lesson from the home **Continue** card, and use an in-page table of contents on
longer articles. Layout directives (`:::center` and
inline `:color[text]{color="#..."}`) round-trip through MDXEditor and render
without raw HTML; colours are validated hex values.

The schedule is derived, not enrolled: active courses in the learner's
disciplines at their locations, plus generated sessions for the next 14 days,
with an authenticated `.ics` export scoped to the selected child. Real
per-course enrollment (`StudentCourse`) remains a later feature.

The learner account page resolves its scope through `getLearnerAccountScope`:
direct account links keep their `SELF`/`GUARDIAN` relationship, household
links include every child as `GUARDIAN`, and the linked household names are
shown alongside the student list. Account links and household links are
deduplicated per student. The learner surfaces share `LearnerHeader` for
branding, language selection and navigation between the Learning portal,
Member portal and Your account, with active-surface indication and Sign out;
the Learning portal link is hidden while learning content is disabled in
General. Member accounts can sign in independently at `/portal/sign-in`
(email/password, SSO or magic link), and disabling learning content preserves
all curriculum rows while blocking `/admin/learning/*`, `/learn` content and
learning APIs. Content shells are fixed at `max-w-6xl` (learning), `max-w-5xl`
(member portal) and `max-w-4xl` (account).

### Belt eligibility (cumulative, per discipline)

A student's trainings for a discipline = count of ALL Present/Late attendance
across **every course of that discipline** (at any location), from their very
first class, **plus a per-discipline trainings credit** that keeps the counter
aligned with the held rank: it is set when the first belt is recorded
(transferring students whose history lives outside the system — the promotion
sheet prefills it with the belt's requirement) and reconciled upward on every
promotion whenever the counter sits below the awarded belt's requirement
(multi-level gradings, override promotions). Skipped lower belts are
backfilled into the student's history (marked "Backfilled", same award
date) so the record shows a complete ladder; current-rank resolution
tiebreaks on ladder order so a backfilled rung never shadows the newer
belt. A belt's `requiredTrainings` is the cumulative total needed to
be awarded that belt (0 for the entry rank) — e.g. Black at 300 means a
student training twice a week across two locations reaches it around the
3-year mark. Each belt's threshold is set once on the discipline's ladder
page rather than recomputed as "what's left" per rank.

Eligibility is surfaced as a badge; recording a promotion requires the
threshold unless the instructor ticks Override (make-up gradings,
exceptional progression). Belt entries that have been awarded cannot be
deleted; history rows denormalise name/colour so they stay readable through
reorganisations. Disciplines with courses cannot be deleted.

### Class sessions & attendance

`ClassSession` rows are generated by `ensureUpcomingSessions()` for the next
14 days whenever the schedule or a course page is viewed; the
`(courseId, date, startTime)` unique constraint makes generation idempotent.
Session `locationId` is a copy taken at generation time so attendance history
survives a course later moving locations. Cancelling a session flips its
`SessionStatus` to `CANCELLED` (kept, not deleted); calendar-break cancellations
also record `cancelledByBreakId`. An optional `notes` field on `ClassSession`
holds the session note saved with the attendance sheet (max 1000 characters) and
is printed on the attendance PDF.

Attendance: one `Attendance` row per (session, student) with status
`PRESENT/LATE/EXCUSED/ABSENT` and `source` `MANUAL` or `CHECKIN`. Staff saves
overwrite any existing row and stamp it `MANUAL` (including an overwritten
`CHECKIN` row). The public check-in flow never overwrites a staff mark: an
existing staff `PRESENT`/`LATE`/`ABSENT`/`EXCUSED` row is returned unchanged
(as `manual` for non-present marks), and a new check-in records `PRESENT` with
source `CHECKIN`. Cancelled sessions are excluded from the public roster and
refused server-side. A kiosk-created `PRESENT`/`CHECKIN` row can be undone
only inside the server-enforced 2-minute window; staff marks and older
check-ins are never removed. `TRAINED_STATUSES` = Present + Late — the basis
for belt eligibility and later retention analytics.

### Historical import (Phase 5)

Migrating schools bring history in five ways: per-student backfill plus four
CSV imports (students, attendance history, belt history, enrollments), all
sharing the 3-step Upload → Validation preview → Import result wizard:

1. **Per-student backfill** — "Add past attendance" sheet on the student
   record: course, date, status. Creates missing past sessions automatically.
2. **Students CSV import** — creates missing students; duplicates (existing
   email, or same name at the same location for blank-email rows) are skipped,
   never updated.
3. **Attendance CSV import** — long format
   (`Date,Course,Email,FirstName,LastName,Status`; student matched by email or
   name, no semicolon splitting), creates missing past sessions, idempotent
   (already-recorded rows skipped), row-level errors for unknown
   courses/students.
4. **Belt history CSV import** — per-discipline (ladder must exist first),
   creates backdated `StudentBelt` rows, same-day duplicates skipped.
5. **Enrollment CSV import** — matches students and existing plans, blank start
   dates default to today, invalid non-blank dates are row errors, and active
   duplicates are skipped.

Each preview reports valid/error/duplicate rows with CSV row numbers, and the
server re-validates on commit.

### Communication (Phase 7)

The scheduler sends six reminder types every tick, each individually
toggleable in Admin → Communication; subject/body templates, the sample-send,
and bulk campaign management live under Admin → Email/Templates/Campaigns:

- **Class reminders** — to ACTIVE/TRIAL students at the session's location
  who train the course's discipline (the check-in population), inside a
  configurable hours-before window.
- **Payment reminders** — once per invoice when it enters the due-soon
  window (days before due), and once more after a configurable number of
  days overdue; manual reminders use their own `payment-manual:` log keys.
- **Birthday emails** — on the day (Feb 29 birthdays only in leap years);
  staff can also send a birthday wish from the Reports celebrations tab.
- **Trial follow-ups** — one email per open trial once it has sat in the
  pipeline past a configurable number of days without converting (Phase 9).
- **Agreement reminders** — once per student per unsigned or out-of-date
  document version; failed scheduler attempts retry up to three attempts.
- **Verification reminders** — per trainer for expiring/expired credentials
  on active verification types (disabled/retired types are skipped) inside the
  configurable window, repeating weekly until renewed and falling back to
  configured staff recipients.

Queued email campaigns (`EmailCampaign` statuses `QUEUED`/`SENDING`/`SENT`)
are drained in batches by the scheduler; **`DRAFT`** campaigns are stored but
excluded until queued.

Recipients: student email, falling back to the guardian; skipped when
neither exists. Every send writes a `NotificationLog` row whose dedup key
(`assessmentId`) enforces once-per-period semantics — a repeated tick or a
restart never re-sends, and the whole pass bails out early when SMTP is
unconfigured so dedup keys are never burned by failed configuration.

Key relationships follow mitch-risk conventions: user deletion preserves
history via `SetNull` ("Deleted user"); delete cascades are explicit and
per-model. Deleting a student removes their photo and attachments from
storage; the orphan sweep collects the light/dark brand logos,
`students.photoKey`, `attachments.storageKey`, trainer-verification document
keys, and learning-asset storage keys as referenced keys.

## 5.1 Identity & Access

- **Auth.js v5**, JWT sessions, sliding-window expiry
  (`operations.sessionTimeoutMinutes`, default 30).
- **Credentials provider** — bcrypt (12 rounds), rate-limited per IP.
- **SSO providers** (Entra ID / Google / generic OIDC), configured in
  DB-backed settings with AES-256-GCM client secrets: identity → email-match
  linking → just-in-time provisioning (passwordless user, default role from
  `sso.autoProvisionRoleId`, Viewer fallback), allowed-domain restriction
  enforced server-side, single-use break-glass recovery URLs restore local
  sign-in in SSO-only mode until a successful SSO-only local sign-in consumes
  them or they are replaced (legacy 24h expiry honored; see
  `lib/break-glass.ts` for the anti-lock-out rules).
- **RBAC:** 28-permission catalog in `lib/permissions.ts` (groups: students,
  incidents, locations, classes, attendance, belts, memberships, analytics,
  communications, learning, administration, profile), three seeded system
  roles (**Admin** — all 28 keys, **Trainer** — 16 floor/learning-author keys,
  **Viewer** — 8 read-only keys). Custom roles via Admin → Roles.
- Every server action/page enforces `requirePermission` (redirect on denial);
  API route handlers use `requireApiPermission` and return HTTP 401/403 JSON;
  the UI hides gated controls entirely.

## 6. Settings & Configuration

DB-backed (`AppSetting`, zod-validated per category in `lib/settings/`):
organization (incl. default country), appearance (logo/colours/radius/page
width, booking-page copy), operations (login throttle, session timeout,
retention, scheduler toggle), files, storage (local/S3/Azure), email (SMTP;
password AES-256-GCM encrypted at rest), email templates, memberships,
communications, sso (provider toggles/client IDs; secrets encrypted). Managed
across the 20-section Admin area in 7 groups (Workspace, Storage, Programs,
Email, Locations, Access & security, Platform). Only deployment
bootstrap belongs in env (`DATABASE_URL`/`DIR`, `AUTH_SECRET`,
`APP_ENCRYPTION_KEY`, `APP_URL`, `CRON_SECRET`, `DATA_STORAGE_PATH`,
`TRUSTED_PROXY_COUNT`).

## 7. Background Jobs

`lib/scheduler.ts` (started by `instrumentation.ts`, Node runtime only, every
5 minutes) executes `lib/cron/run-jobs.ts`:

- retention/token pruning: audit-log retention, password-reset tokens, expired
  portal tokens, expired learner invites and used/expired learner sign-in and
  reset tokens, email-log retention;
- the orphaned-file sweep (storage-writer contract: any new storage key format
  must be registered there);
- session generation two weeks ahead;
- membership-hold auto-resume and recurring invoice generation (attendance-
  gated plans skip cycles without trained attendance);
- reminders: class, payment due/overdue, birthday, trial follow-up, agreement,
  and verification expiry;
- queued email campaign drain (batched);
- `cron.lastRun` timestamp for Admin → Scheduling.

External trigger: `GET /api/cron/run` with `x-cron-secret` (constant-time
compare, rate-limited).

## 8. Security Architecture

- **CSP built in `lib/csp.ts`, applied by `proxy.ts`** — nonce-based, `strict-dynamic`, document GETs only;
  never rewrites headers on Server-Action POST/RSC requests; no
  `upgrade-insecure-requests`; HSTS delegated to the reverse proxy.
- Secrets compared in constant time (`lib/timing-safe.ts`); rate limiting
  in-memory per process.
- Upload validation: MIME allowlist + magic bytes (`lib/upload-validation.ts`).
- Photos and attachments are served only via authenticated routes. The organization logo is the sole public object route, because it appears on unauthenticated pages.
- Audit log for every state-changing admin action (`AUDIT_ACTIONS`).

## 9. Deployment Architecture

```
Internet → reverse proxy (TLS) → Next.js standalone (node:22.23.5-slim)
                                    ├─ Postgres mode: db (postgres:17-alpine)
                                    └─ Lite mode: PGlite in-process, volume-mounted data dir
File storage: local-disk volume (S3/Azure swappable in Settings)
SMTP: provider-agnostic (configured in Settings)
```

- `docker-compose.yml` — app + Postgres 17 (recommended for production)
- `docker-compose.lite.yml` — single container, embedded PGlite
- `docker-compose.db-only.yml` — Postgres only, for local development
- Entrypoint applies migrations in the appropriate mode and seeds once
  (idempotent, marker file).
- Health: `GET /api/health` (200 + `{status:"ok"}`).

## 10. Key Design Decisions

1. **PGlite as the embedded engine** instead of SQLite — one schema, full
   Postgres semantics, and the deployment choice is an env var.
2. **Migrations stay canonical Postgres DDL**; the lite runner consumes them
   as data (checksum ledger) rather than forking the migration history.
3. **Trainer = roster entity + optional User link** — guest instructors never
   need accounts; trainer logins arrive via the seeded Trainer role.
4. **Credentials-only auth in Phase 0**; SSO returns in a later phase using
   the proven mitch-risk pattern.
5. **Belt ladders are per discipline, not per course.** A student's rank is
   global across all locations teaching that discipline. Eligibility counts
   cumulative attendance across ALL courses of the discipline combined.
6. **Manual payments first** (cash/transfer/terminal recording) — gateways
   (Stripe/SEPA/PayPal) are Phase 12+ and shape invoices only then.
7. **Historical import over synthetic credits** — migrating schools import
   dated rows (which create real past sessions) rather than a per-student
   starting-credit offset, keeping the data model honest.
8. **Cookie-based locale, no `[locale]` URL segment** — staff and public
   visitors pick a language per device (`NEXT_LOCALE`), with Admin → General
   providing the school-wide default. Automated email uses that default;
   generated PDFs follow the viewer's locale. Authored content (templates,
   documents, names) is never translated automatically.