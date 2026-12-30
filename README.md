<div align="center">
  <img src="docs/public/favicon.svg" width="88" alt="Mitch‑Dojo logo" />
  <h1>Mitch‑Dojo</h1>
  <p><strong>Run your dojo. Own your data. Brand it as your own.</strong></p>
  <p>A self-hosted, white-label dojo management platform for martial arts schools. Free, open-source, deploy anywhere.</p>
  <p>
    <a href="https://github.com/mitchelljfranklin/mitch-dojo/actions"><img src="https://img.shields.io/github/actions/workflow/status/mitchelljfranklin/mitch-dojo/ci.yml?branch=master&style=flat-square" alt="CI" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-brightgreen?style=flat-square" alt="License: AGPL v3" /></a>
    <a href="https://github.com/mitchelljfranklin/mitch-dojo/releases/latest"><img src="https://img.shields.io/github/v/release/mitchelljfranklin/mitch-dojo?style=flat-square" alt="GitHub release" /></a>
    <a href=".nvmrc"><img src="https://img.shields.io/badge/Node-22.23.5%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node 22.23.5+" /></a>
    <a href="docker-compose.yml"><img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Compose" /></a>
    <a href="docs/configuration/appearance.md"><img src="https://img.shields.io/badge/white--label-ready-dc2626?style=flat-square" alt="White-label ready" /></a>
    <a href="https://dojo.mitchforge.com"><img src="https://img.shields.io/badge/docs-live-646CFF?style=flat-square&logo=vitepress&logoColor=white" alt="Documentation" /></a>
    <a href="https://github.com/mitchelljfranklin/mitch-dojo/stargazers"><img src="https://img.shields.io/github/stars/mitchelljfranklin/mitch-dojo?style=flat-square" alt="GitHub stars" /></a>
  </p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#features">Features</a> ·
    <a href="#white-label-branding">White-label</a> ·
    <a href="#documentation">Documentation</a> ·
    <a href="ARCHITECTURE.md">Architecture</a>
  </p>
</div>

---

## What it handles

| 🥋 Run the floor | 💳 Run the office | 🎨 Make it yours |
|:---|:---|:---|
| Students, households, multi-location classes, QR check-in, belt ladders, gradings, attendance history, and CSV imports | Plans, invoices, manual payments, overdue tracking, reminders, campaigns, trial pipeline, and a member portal | White-label name, logos, and colours; 12 languages; branded booking page, emails, and PDFs |

## Why Mitch‑Dojo

Dojo management is a real operational problem — but a small one. Commercial platforms like Zen Planner, Kicksite, and Clubworx sell subscriptions per member, lock your data behind their dashboards, and carry feature sets aimed at multi-location fitness franchises. These are excellent products built by talented teams.

But that value comes at a cost — the per-member subscription, the onboarding overhead, the data you can't export. For an instructor or office manager running a single school, that barrier is real.

Mitch‑Dojo strips dojo management down to its essentials: know who is training, when, and how far they have progressed. Record attendance, track belts, bill memberships, remind people about class, and give families a portal to check progress and balance. No SMS marketing, no funnel builders, no per-member fees. Your data stays in your database, exportable to CSV at any time, running in Docker Compose.

---

## Quick Start

### Pre-built image (recommended)

No build tools required — just Docker. Use the pre-built image from
[GitHub Container Registry](https://github.com/mitchelljfranklin/mitch-dojo/pkgs/container/mitch-dojo):

```bash
curl -O https://raw.githubusercontent.com/mitchelljfranklin/mitch-dojo/master/docker-compose.pull.yml
# Create a local .env with required values (openssl rand -hex 32 for each):
# POSTGRES_PASSWORD, AUTH_SECRET, APP_ENCRYPTION_KEY, CRON_SECRET
# (Compose refuses to start when any required value is missing.)

docker compose -f docker-compose.pull.yml up -d
# Open http://localhost:3000 — first visit walks you through admin setup
```

### Build from source

```bash
git clone https://github.com/mitchelljfranklin/mitch-dojo.git
cd mitch-dojo
# Create a local .env with required values (openssl rand -hex 32 for each):
# POSTGRES_PASSWORD, AUTH_SECRET, APP_ENCRYPTION_KEY, CRON_SECRET
# (Compose refuses to start when any required value is missing; the container
# also refuses CRON_SECRET shorter than 32 characters.)

docker compose up -d --build
# Open http://localhost:3000 — first visit walks you through admin setup
```

> Production compose files have no default secrets or database password:
> supply `POSTGRES_PASSWORD`, `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and
> `CRON_SECRET` via a local `.env` or the shell environment. `POSTGRES_PASSWORD`
> must be URL-safe/hex because it is interpolated unencoded into `DATABASE_URL`.
> PostgreSQL is not published to the host by these files — only the app
> container reaches it. Upgrading an existing checkout? Create `.env` first and
> reuse your existing `APP_ENCRYPTION_KEY` (and DB password) — see the
> [Docker Compose upgrade notes](docs/deployment/docker.md#upgrading-from-inline-compose-values).

### Lite mode (single container, embedded database)

No external database required — an embedded PostgreSQL 18 (PGlite) lives in a volume.
Create a local `.env` with `AUTH_SECRET`, `APP_ENCRYPTION_KEY` and `CRON_SECRET`
(each `openssl rand -hex 32`); Compose refuses to start if any is missing:

```bash
docker compose -f docker-compose.lite.yml up -d --build
# … or the pre-built image (no build tools needed):
docker compose -f docker-compose.lite-pull.yml up -d
```

Ideal for a 64-bit Raspberry Pi (arm64) or a small VPS; the published image is multi-architecture (`linux/amd64` and `linux/arm64`). Both modes share one schema and one migration set; switching is a single environment variable. See the [Lite Mode guide](docs/deployment/lite.md) for the full runbook including backups. Lite installs created on PostgreSQL 17 need a one-time migration — see [Migrating to PostgreSQL 18](docs/deployment/pglite-pg18-migration.md).

---

## Features

### Students & Locations
- Multi-location enrolment with exactly one **primary (home) dojo** per student
- Photos, attachments, guardian contacts (with relationship) and emergency contacts, structured addresses
- Disciplines assignment — a student's rank is per discipline, global across all locations teaching it
- **Households** grouping siblings under one family contact and notes, with guardian-detail inheritance, member summaries, shared outstanding balance, active/trial consent badge, learner portal access state, and URL-backed search/portal-state filters
- Student record with deep-linkable tabs (overview, attendance, belts, agreements, incidents, notes), per-discipline belt progress, household/portal/learning context, real attendance totals, and 90-day attendance rate
- Full lifecycle statuses (trial, active, inactive, alumni), saved list segments (all/active/trial/new this month/at-risk), and CSV import/export

### Classes & Schedule
- Trainer roster with optional login accounts, enriched cards, status/verification filters, a readiness banner (active trainers, required credentials only) and a direct verifications action — guest instructors never need one
- **Trainer verifications** — school-defined credential types (e.g. working-with-children checks, first aid, insurance) with numbers, expiry tracking, document scans, active-type status chips, optional vs required semantics, and expiry reminders
- Courses tied to exactly one location and one discipline, with recurring weekly times
- Per-session-date **trial capacity** limiting public bookings onto a weekly class (other dates of the same slot remain bookable)
- Sessions auto-generated two weeks ahead, idempotently; weekly timetable view per location
- **Calendar breaks** — close a location, or all locations, for a date range; sessions inside the break are not generated and already-scheduled ones are cancelled
- Location moves keep attendance history intact

### Attendance & QR Check-in
- Session sheets: Present, Late, Excused, Absent — with bulk mark-all, live roster progress, optional **session notes** (saved and printed on the attendance PDF), and QR/manual source tags
- Attendance browser listing every session past and upcoming with marked/trained counts, **Today / This week / Last 4 weeks / Next 7 days** presets, and a **needs marking** banner/filter
- Printable branded attendance PDF per session (including session notes)
- No-login QR check-in pages per location, secured by an explicit, audited, revocable token and printable QR sheet (`/print/checkin/<locationId>`)
- Kiosk mode with guarded **2-minute Undo** for kiosk-created check-ins; the kiosk never overwrites a staff mark
- Check-ins feed belt eligibility automatically (Present and Late both count)
- Students with overdue invoices can be suspended from check-in automatically

### Belts & Gradings
- Per-discipline belt ladders — Karate and Jujitsu students progress independently
- Cumulative eligibility: every trained session across all courses of a discipline counts toward the next rank
- Threshold per belt with instructor override for make-up gradings
- **Grading events** — snapshot the eligible students, email invitations with failed-send retry, record outcomes in bulk, guard closing while candidates are pending, and download candidate-list and promoted-certificate PDFs
- Full promotion history that stays readable through ladder reorganisations
- Printable student report card (rank, training summary, and balance for roles with `memberships:view`) for parents

### CSV Imports
- Shared **3-step import wizard** (Upload → Validation preview → Import result) for students, attendance history, belt history, and enrollments
- Row-numbered validation previews with valid/error/duplicate counts, downloadable CSV templates, idempotent commit, and a Created/Skipped/Duplicates/Failed summary

### Memberships & Payments
- Plan builder with billing periods and pricing
- Auto-generated recurring invoices, optionally tagged to a location for per-location revenue
- Configurable **tax / GST** rate on new invoices, captured at issue time
- Membership **hold** (pause/resume) with an optional auto-resume date
- Manual payment recording (cash, transfer, terminal) with partial payments and full history
- **Bulk payment** — select several open invoices and settle them in one pass; the same selection bar sends **bulk reminders**
- Single-invoice **Send reminder** action with its own audit/log namespace that never consumes automatic reminder keys
- Accessible segmented payment-method radios; bank transfers require a reference
- Bulk **enrollment CSV import** matching students and plans (through the shared 3-step preview wizard)
- Membership summary strip (Est. MRR, active members, paused holds, outstanding) and next-billing-run card
- Printable branded invoice PDF; overdue tracking with configurable windows and automatic check-in suspension

### Communication
- Scheduler-driven reminders: upcoming class, payment due/overdue, birthdays, trial follow-ups, agreement reminders, and trainer-verification expiry reminders
- Every reminder individually toggleable with its own timing window
- **Bulk email campaigns** to an audience (all/location/discipline/course/overdue), with recipient-list chips/validation, **saved drafts** (queued later), and scheduler-drained delivery
- Editable subject/body templates with tokens and a sample-send to test delivery
- Email log with statuses, failure errors, and one-click retry

### Trials & Leads
- Public trial-booking page at `/book` — for yourself or a child (guardian contact captured), pending submit state, rate-limited, honeypot-protected, branded; respects per-session-date capacity
- Lead pipeline (New → Contacted → First class → Converted/Lost) in List or Board view with guarded stage transitions, quick stage actions (mark contacted, reopen, mark lost), enriched lead rows/cards and live stage filters; the convert sheet can enroll and create the first invoice in one step
- Follow-up due callout for stale First class leads, automated follow-up emails, and booking confirmations to prospects
- Conversion stats (open, follow-up due, converted this month, conversion rate) and one-click conversion to an active student

### Member Portal
- Staff-emailed magic links (hashed tokens, 30-day expiry); single-student or whole-household links
- Invite-only member accounts with local passwords, SSO, and one-time email sign-in links; guardian household accounts; separate learner sessions; standalone member portal sign-in at `/portal/sign-in`
- Optional learning-content switch (Admin → General): hide and block the curriculum while member portal accounts, invitations, magic links and sign-in keep working
- Rank-gated curriculum pages with a managed menu; locked and hidden pages; private images
- Staff page **Preview** as a selected student with **Why visible?** explanations and **Try other states**; learner **Previous / Next** navigation between visible unlocked pages in menu order, **Continue** resume per child, in-page table of contents on long articles, and search across visible unlocked lessons
- Page **Version history** with validated restore (including rules/student grants), plus a **Learners** onboarding tab with account/invite filters and a guided **Get started** checklist; invite sheet with recipient choice and copyable invite links when email is unavailable or fails
- Optional unlisted YouTube video per page, including embeds placed anywhere in the body (privacy-enhanced; no self-hosted media), per-student access grants, center/text-colour layout directives, menu-health and schedule-readiness checks, and unused-image cleanup
- **Class schedule** page with the learner's weekly timetable, upcoming classes, and an `.ics` download, derived from their disciplines and locations
- Portal uses six URL-backed tabs (**Overview**, **Classes**, **Progress**, **Billing**, **Documents**, **Details**); Overview leads with **Next class** and a **Needs attention** checklist (documents, balance, missing contact details) plus simplified progress and an account summary, with upcoming classes/calendar and recent attendance under their tabs
- Household child switcher remembers the **last child viewed** in a cookie (`?child=` always wins)
- Documents & consent — members read and digitally sign the school's agreements
- **Self-service**: update their own contact details and email preferences (audit-logged)
- **Downloads**: their own invoice and agreement PDFs (signed agreements download as the signed copy), plus an `.ics` calendar of upcoming classes
- Student → guardian recipient fallback for links and all communications

### Analytics & Reports
- **Range presets** (30 days / 90 days / 12 months) and location scope driving KPI cards, charts, at-risk list, table, and CSV export; KPI deltas compare the previous equal-length period
- Overview counters, weekly attendance trend with location filter, monthly recorded revenue
- At-risk retention list surfacing students whose training has lapsed
- Members-per-location breakdown
- **Reports**: URL tabs **Attendance / Revenue / Celebrations** with counts, window and location filters, print-friendly output that hides navigation/actions, CSV exports, per-student attendance rate, birthdays & training anniversaries (with birthday wishes), revenue by plan with estimated monthly recurring revenue, and an **Outstanding balance** card

### Compliance
- Health & medical section on the student record (medications, conditions, injuries), permission-gated as PHI
- School-managed agreement documents (privacy notice, informed consent, safety expectations, or your own) — versioned, disable/delete freely
- Digital signing through the member portal; staff-recorded paper fallback; printable branded forms
- Re-sign required automatically whenever a document's version moves past a signature
- **Compliance matrix** — every active/trial member × enabled agreement with signed / re-sign / unsigned cells, filters, CSV export, inline paper-signature recording, bulk “Remind selected” (SENT dedupe, retries FAILED; scheduler retries failures up to 3 attempts), optional scheduler reminders, and an optional check-in gate
- **Incident reports / accident book** — dated, severity-rated incidents linked to a student and/or location, with search/severity/location/status filters, summary stats, structured detail view, required closing note, reopen with dedicated audit entry, closing-note CSV export, and per-student history

### White-label branding
Mitch‑Dojo is designed to run as **your school's platform**, not ours. Branding is runtime configuration in [Admin → Appearance](docs/configuration/appearance.md) and [Admin → Email](docs/configuration/email.md) — no theme files to edit or rebuild.

- **Organization identity** — your school name drives the sidebar, browser titles, booking page, member portal, check-in screens, PDFs, and the `{{appName}}` email token
- **Logo system** — upload a light-background logo and an optional dark-background variant; the app swaps them automatically with the theme, login and public pages included
- **Email identity and logo** — set the From name/address under Admin → Email and choose which logo emails use (primary, or the dark variant on a dark plate)
- **Your colours and layout** — primary/secondary colours, corner radius, and content width for the staff UI (brand colours apply to the light theme; dark mode keeps its contrast-tuned palette)
- **Your booking copy** — replace the public booking headline and description with your own words
- **Branded PDFs** — invoices, report cards, attendance sheets, and printable agreements carry your organization name and primary logo; invoices also use your primary accent colour for status
- **Your domain** — point a custom domain at the deployment and set `APP_URL`; TLS and host routing live at the reverse proxy, not in the app
- **Clear boundaries** — this is controlled white-labeling, not arbitrary CSS/HTML injection; the source repository and documentation remain Mitch‑Dojo, and the AGPL-3.0 license still applies

### Languages & translation
- **12 languages**, selectable per device and configurable as the school default in Admin → General
- Language is stored in a cookie (`NEXT_LOCALE`); there is no `/en/` or `/es/` URL prefix. Switching is a soft refresh, so typed form values and selections survive
- Staff UI, auth screens, public booking, member portal, QR check-in, the learning portal, automated emails, and PDF labels are translated
- PDFs bundle **Noto Sans** families for Latin/Cyrillic, Arabic, Devanagari, and Japanese/Korean/Simplified Chinese
- **Authored content stays as written**: email template copy, agreement documents, course/plan names, notes, and custom role names are never machine-translated

| Language | Code | Status |
|---|---|---|
| English | `en` | Source catalog |
| Spanish | `es` | Complete |
| Portuguese | `pt` | Initial machine-assisted translation |
| French | `fr` | Initial machine-assisted translation |
| German | `de` | Initial machine-assisted translation |
| Italian | `it` | Initial machine-assisted translation |
| Japanese | `ja` | Initial machine-assisted translation |
| Korean | `ko` | Initial machine-assisted translation |
| Chinese (Simplified) | `zh` | Initial machine-assisted translation |
| Arabic | `ar` | Initial machine-assisted translation; RTL layout is best-effort |
| Hindi | `hi` | Initial machine-assisted translation |
| Russian | `ru` | Initial machine-assisted translation |

**Translation status.** English and Spanish are the maintained reference catalogs. The other ten are an initial machine-assisted pass. Key parity, ICU parsing, argument parity, plural/select structure, and key-name validity are enforced by the catalog tests; dates/numbers/currency use locale-aware formatting. Wording still benefits from native review. Corrections are welcome — edit the relevant `messages/<code>.json` value and run the catalog tests.

**PDF fonts.** PDFs use bundled Noto Sans families — Latin/Cyrillic, Arabic, Devanagari, and regional Japanese/Korean/Simplified Chinese — so all twelve languages can render without falling back to English. The fonts are OFL-licensed. Arabic and Hindi require complex-script shaping, and Arabic needs RTL pagination; both are best-effort and should be checked with real names before relying on them for official documents. CJK and Latin/Cyrillic rendering are straightforward.

**Adding a language.** The process is documented in [Adding a Language](docs/advanced/adding-a-language.md): add a catalog, register the locale, add the loader, and update the test fixture maps. The parity test fails until every key exists.

### Access Control
- 3 system roles (Admin, Trainer, Viewer) + custom roles
- 28 granular `resource:action` permissions
- UI controls hidden (not greyed) — a Viewer sees a clean read-only screen
- Single sign-on via Microsoft Entra ID, Google, or any OpenID Connect provider, with just-in-time provisioning
- SSO-only mode with anti-lock-out and a single-use **break-glass** recovery URL that stays valid until used or replaced

### Security
- bcryptjs at 12 rounds for passwords and break-glass tokens
- AES-256-GCM encryption at rest for SMTP credentials, SSO client secrets, and cloud-storage keys
- Nonce-based `strict-dynamic` Content Security Policy
- Magic-byte file signature validation on uploads
- Rate limiting on login, password reset, break-glass, booking, and the cron endpoint
- Constant-time secret comparison; in-app secrets never returned to the client
- Audit log for every state-changing admin action, preserved through user deletion
- Private vulnerability reporting and a documented [security policy](SECURITY.md)

### Platform
- **Admin home** (`/admin`): permission-filtered directory with search, live status hints, setup checklist, health summary, and recent activity; **Health** page with diagnostics and copyable support details
- **Global navigation**: header **Create** menu, `Ctrl/⌘+K` / `?` command palette for pages, admin sections, and create actions, plus single-key shortcuts **S / C / P / I** that are ignored while typing or when a dialog/sheet is open
- **Staff profile**: split Account and Password cards plus read-only Role & access and Session cards
- Built-in 5-minute scheduler (session/invoice generation, hold auto-resume, reminders, campaign drain, token/log pruning, orphan-file sweep) or external trigger via a secured endpoint
- Dual-mode database: PostgreSQL server or embedded PGlite — one schema, one migration set
- DB-backed settings for everything runtime-configurable; no file edits after deploy
- Two deployment modes with Docker Compose (app + Postgres, or single embedded container)

---

## Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js 22.23.5+, 24.22.1+, or 26.12.1+ |
| Framework | Next.js 16 (App Router) + TypeScript strict |
| Database | PostgreSQL 17 (server) / PostgreSQL 18 embedded (lite) + Prisma ^7 |
| UI | Tailwind CSS v4 + shadcn/ui (light/dark) |
| Auth | Auth.js v5 (credentials + SSO) |
| Email | Nodemailer SMTP + React Email templates |
| Charts | recharts |
| Tests | Vitest + Playwright |
| Deployment | Docker Compose |

Payment gateways (Stripe/SEPA/PayPal) and a REST API are the planned final phase — invoices are already shaped for them.

---

<details>
<summary><strong>Reverse Proxy Configuration</strong></summary>

The app is designed to run behind a TLS-terminating reverse proxy (Caddy, nginx, etc.). Auth.js runs with `trustHost` enabled.

**Your proxy must forward:**
- `Host` / `X-Forwarded-Host` — public hostname
- `X-Forwarded-Proto` — `https`
- `X-Forwarded-For` — client IP (for rate limiting)

**Required configuration:**
- Set `APP_URL` to your public HTTPS URL (e.g. `https://dojo.example.com`)
- Set `TRUSTED_PROXY_COUNT` to the number of trusted proxies (defaults to `0`; set to `1` behind a single proxy like Caddy/nginx)
- Do not expose port 3000 publicly — route only through the proxy
- `AUTH_URL` defaults to `APP_URL`; set explicitly only if auth must use a different origin

**Caddy** (`Caddyfile`, `TRUSTED_PROXY_COUNT=1`):
```caddy
dojo.example.com {
    reverse_proxy app:3000
}
```

**nginx** (`TRUSTED_PROXY_COUNT=1`):
```nginx
server {
    listen 443 ssl;
    server_name dojo.example.com;
    location / {
        proxy_pass http://app:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

</details>

---

## Operations

### Scheduled jobs

Jobs run inside the app by default — every five minutes, no external scheduler needed. Check **Admin → Scheduling** for the last run time; disable the built-in scheduler there if you'd rather trigger externally:

```bash
curl -H "x-cron-secret: <your CRON_SECRET>" http://localhost:3000/api/cron/run
```

Triggers: class/payment/birthday/trial follow-up/agreement/verification reminders, queued email campaigns, membership-hold auto-resume, recurring invoice generation, session generation, audit log pruning, email log pruning, staff password-reset pruning, portal-token and learner-token/invite pruning, and the orphaned file sweep.

### Testing

Integration tests hit a real PostgreSQL database and delete/reset data. Run against a dedicated test database:

```bash
# Create and migrate the test database
docker compose exec db createdb -U mitch mitch_dojo_test
DATABASE_URL="postgresql://mitch:mitch@localhost:5432/mitch_dojo_test?schema=public" npx prisma migrate deploy

# Run tests
TEST_DATABASE_URL="postgresql://mitch:mitch@localhost:5432/mitch_dojo_test?schema=public" npm run test
npm run test:e2e    # Playwright (also needs DATABASE_URL pointed at the test database)

# Optional: seed realistic demo data for manual review (guarded to *test* databases)
DATABASE_URL="postgresql://mitch:mitch@localhost:5432/mitch_dojo_test?schema=public" npm run db:seed:demo
```

See [Demo Seed Data](docs/advanced/demo-seed.md) for demo accounts, public links and coverage.

### Backup

```bash
# Database (Postgres mode)
docker exec mitch-dojo-db-1 pg_dump -U mitch mitch_dojo | gzip > dojo-$(date +%F).sql.gz

# Uploaded files (photos, attachments, logo)
docker run --rm -v mitch-dojo_app_data:/data -v "$PWD":/backup alpine \
  tar czf /backup/dojo-files-$(date +%F).tar.gz -C /data .
```

Lite mode backs up its whole database as a volume snapshot — see the [Backups guide](docs/deployment/backups.md).

> Do not run `docker compose down -v` unless you intend to wipe data.

---

## Documentation

| Document | Description |
|----------|-------------|
| [Live documentation](https://dojo.mitchforge.com) | Hosted user guides, configuration, deployment, and screenshots |
| [User Documentation source](docs/index.md) | VitePress site in `docs/` (`npm run docs:dev`) |
| [Architecture](ARCHITECTURE.md) | Full platform architecture, data model, and design decisions |
| [Phase Review](phasereview.md) | Remaining and potential work, tracked openly |

---

## Contributing

While I believe AI can be a powerful tool for development — and I personally use AI assistants to help manage documentation and reviews — it must remain a tool in the hands of a capable developer. In this project, **you are the pilot**; you are responsible for coding, confirming, and refining your contributions.

To help those using AI tools, I've created an [AGENTS.md](AGENTS.md) file specifically for your assistants to follow. Please ensure your agent adheres to these guidelines, as non-compliant code will be rejected regardless of how well it functions.

Most importantly, please ensure you **fully understand the code you are submitting**. A "black box" approach where AI generates code that the human contributor doesn't understand is not permitted here.

---

## License

[AGPL-3.0](LICENSE)
