# Demo Seed Data

For manual review, walkthroughs and screenshots you can seed a realistic
school into a dedicated **test** database.

## Postgres (bash)

```bash
# Create/migrate a dedicated test database, then seed demo data
DATABASE_URL="postgresql://mitch:mitch@localhost:5432/mitch_dojo_test?schema=public" \
  npx prisma migrate deploy

DATABASE_URL="postgresql://mitch:mitch@localhost:5432/mitch_dojo_test?schema=public" \
  npm run db:seed:demo
```

## Postgres (PowerShell)

```powershell
$env:DATABASE_URL = "postgresql://mitch:mitch@localhost:5432/mitch_dojo_test?schema=public"
npx prisma migrate deploy
npm run db:seed:demo
```

## PGlite (throwaway local data directory)

PGlite is single-process: make sure no dev server is running on `:3000`, apply
the shared migrations with the lite runner first, then seed with
`DATABASE_PROVIDER=pglite` and the override flag:

```bash
DATABASE_PROVIDER=pglite \
DATABASE_DIR=./.data/demo-pglite \
ALLOW_DEMO_SEED_ON_THIS_DB=1 \
  npm run db:deploy:lite

DATABASE_PROVIDER=pglite \
DATABASE_DIR=./.data/demo-pglite \
ALLOW_DEMO_SEED_ON_THIS_DB=1 \
  npm run db:seed:demo
```

> On first boot of the lite DB the base seed (roles/settings/locations/ladders)
> is not required for the demo seed, but the migrations (`db:deploy:lite` or
> `prisma migrate deploy`) must already be applied.

## Guard and scope

- For Postgres, the database **name** parsed from `DATABASE_URL` must contain
  `test`; the guard ignores `test` appearing in the username, password, host or
  query string. `ALLOW_DEMO_SEED_ON_THIS_DB=1` only applies to PGlite.
- The seed is idempotent and refreshes demo-scoped records: accounts at
  `@sakura-demo.test` / `@demo.mitch-dojo.test`, demo courses/learning pages,
  deterministic demo invoices (id prefix `demo-invoice-`, numbers 9000+),
  `[Demo]` incidents and demo-tagged email/audit rows. Re-running refreshes
  them instead of duplicating them; invoices created in the app keep their own
  IDs and are not deleted.
- **Dedicated test database only.** Because this is a single-school app, the
  seed configures the shared school configuration: organization name/booking
  copy/settings, the Main Dojo/Northside Dojo/Riverside Studio locations and
  check-in tokens, the Karate/Jujitsu belt ladders, the seeded agreement
  document templates (bumping the safety document to v1 if still at v0), and
  the demo learning page tree. It also refreshes any same-named demo training
  timetables/courses/plans/trainers/households. It does not delete non-demo
  students or plans, but do not run it against a test database whose school
  configuration you need to keep.
- The seed runs sequentially without a single wrapping transaction; it is
  idempotent, so re-running repairs a partially completed run. Start from a
  fresh migrated test database when upgrading from an older demo-seed version
  (older random-ID demo invoices are not matched by the deterministic
  `demo-invoice-` cleanup prefix).
- Binary storage artifacts (student photos, student attachments and trainer
  verification documents) are not seeded because they require files in
  `DATA_STORAGE_PATH`; those panels show their normal empty states.

## What is seeded

- Three active locations (Main Dojo, Northside Dojo, Riverside Studio) plus one
  inactive location, a calendar break and check-in tokens for the active sites.
- Karate and Jujitsu ladders, seven courses with weekly slots (including a
  Jujitsu class at Northside), 12 weeks of past sessions with attendance and
  two weeks of upcoming sessions (including two cancelled Riverside classes
  inside the break).
- 18 students across ACTIVE/TRIAL/INACTIVE/ALUMNI, two households with junior
  students, guardian/emergency contacts, medical notes, belt histories aligned
  with grading dates, two Karate gradings (one closed, one upcoming) and a
  closed Jujitsu grading.
- Six membership plans (including an attendance-gated plan and inactive legacy
  plan), active/paused/ended enrollments, paid/open/overdue/void invoices,
  partial and full payments across six months, and item invoices.
- Three trainers (one linked to the Trainer login, one inactive), verification
  types and valid/expiring/expired/missing verification records.
- Agreement documents with current, stale (re-sign required) and unsigned
  signatures; four incidents covering minor/moderate/serious severities and
  open/closed status.
- Published learning pages (home, curriculum, rank-locked page with a student
  grant, Jujitsu material, schedule, draft) and member accounts.
- Email log rows (sent/failed), sent campaigns and tagged audit history.

## Demo logins

All demo accounts use `DemoPassw0rd!2026`.

| Surface | Account | Role / scope |
| --- | --- | --- |
| Staff (`/login`) | `admin@demo.mitch-dojo.test` | Admin |
| Staff | `coach@demo.mitch-dojo.test` | Trainer (linked to Marcus Silva) |
| Staff | `frontdesk@demo.mitch-dojo.test` | Front Desk (Demo) (custom role) |
| Staff | `viewer@demo.mitch-dojo.test` | Viewer (read-only) |
| Member portal (`/learn/login` or `/portal/sign-in`) | `maya.patel@sakura-demo.test` | Adult student — Blue Karate / Green Jujitsu |
| Member portal | `sarah.bennett@sakura-demo.test` | Guardian of Bennett household |
| Member portal | `liam.carter@sakura-demo.test` | Adult student — Green Karate |

## Public surfaces

- Booking: `/book` (future sessions with trial capacity limits)
- QR check-in kiosk: `/checkin/demo-checkin-main-dojo?kiosk=1`
- Member portal (Liam): `/portal/welcome?token=demo-portal-liam-2026`
- Member portal (Bennett household): `/portal/welcome?token=demo-portal-bennett-2026`

> Demo tokens are fixed, well-known strings for local review only. Never run
> the demo seed against production data.
