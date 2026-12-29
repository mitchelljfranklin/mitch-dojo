# Features

## Students & locations

- Multi-location enrolment — students train at one or more dojo sites with exactly one **primary (home) dojo**
- Photos, attachments, guardian and emergency contacts, structured addresses with an org-wide default country
- Disciplines assignment — a student's rank lives per discipline, globally across all locations teaching it
- **Households** — siblings grouped under one family contact and notes, with guardian-detail inheritance, member/belt summaries, shared outstanding balance, active/trial consent badge, learner-portal access state, and URL-backed search / portal-state filters
- Student record with deep-linkable tabs (overview, attendance, belts, agreements, incidents, notes), real attendance totals and 90-day rate, belt progress, and household/portal/learning context
- Statuses for the full lifecycle: trial, active, inactive, alumni; saved list segments (all, active, trial, new this month, at risk), CSV import/export and selected-student export

## Classes & schedule

- Trainer roster with optional login accounts, enriched cards (contact, bio, linked account, course count), status and verification filters with a readiness banner, and a direct verifications action — guest instructors never need one
- **Trainer verifications** — school-defined credential types (working-with-children checks, first aid, insurance…) with numbers, expiry dates, scanned documents, active-type status chips, expiry reminders, and a readiness banner that counts active trainers and required credentials only (optional expiries stay visible without marking attention)
- Courses tied to exactly one location and one discipline, with recurring weekly training times
- Sessions auto-generated two weeks ahead, idempotently; a weekly timetable view per location
- **Calendar breaks**: close a location, or all locations, for a date range (holidays, renovations) — no sessions are generated inside the break and already-scheduled ones are cancelled
- Location moves keep attendance history intact (the location is stamped on each session)

## Attendance & QR check-in

- Attendance sheets per session: Present, Late, Excused, Absent — with bulk marking, one-click check-in, live roster progress, and optional **session notes** saved on the session and included on the PDF
- An **attendance browser** listing every session past and upcoming with marked/trained counts, one-tap **Today / This week / Last 4 weeks / Next 7 days** presets, and a **needs marking** banner/filter for recent unmarked sessions
- Printable branded **attendance PDF** per session (including session notes)
- No-login QR check-in pages per location, secured by an explicit, audited, revocable token; printable QR sheet per location
- Kiosk check-in with a guarded **2-minute Undo** for kiosk-created check-ins — the kiosk never overwrites a staff mark (staff-mark protection is enforced server-side)
- Check-ins feed belt eligibility automatically (Present and Late both count)
- Students with overdue invoices can be suspended from check-in automatically

## Belts & gradings

- Per-discipline belt ladders — Karate and Jujitsu students progress independently
- Cumulative eligibility: every trained session across all courses of a discipline counts toward the next rank
- Threshold per belt, set once on the ladder; instructors can override for make-up gradings
- **Grading events** — snapshot eligible candidates, email invitations (with failed-send retry), record promotions/absences in bulk, close only when no candidate is pending, and download the branded candidate-list and promoted-certificate PDFs
- Full promotion history with denormalised names/colours so records stay readable through ladder reorganisations

## Historical import

- Per-student "add past attendance" backfill sheet (creates missing past sessions automatically)
- Shared **3-step import wizard** (Upload → Validation preview → Import result) across four CSV imports — students, attendance history, belt history, and enrollments — with downloaded templates, row-numbered error/duplicate previews, and an import summary
- Attendance CSV import — idempotent, row-level errors reported, never auto-creating students or courses
- Belt-history CSV import per discipline, with backdated awards

## Memberships & payments

- Plan builder with billing periods, pricing, active/inactive toggle, and attendance-gated billing
- Enrollments (including bulk CSV enrollment import), membership holds with optional auto-resume, and auto-generated recurring invoices (optionally tagged to a location for per-location revenue)
- Manual payment recording — cash, transfer, terminal — via an accessible segmented method control, with partial payments, bulk payment, single/bulk invoice reminders, and a full payment history per invoice
- Printable invoice PDF; overdue tracking with configurable due windows, automatic check-in suspension, and payment reminder emails
- Membership and invoice pages include summary strips (MRR, active members, paused holds, outstanding balance)

## Communication

- Scheduler-driven reminders: upcoming class, payment due/overdue, birthdays, trial follow-ups, agreement reminders, and trainer-verification expiry reminders
- Every reminder individually toggleable with its own timing window
- Editable subject/body templates with tokens, and a sample-send to test your SMTP setup
- Bulk email campaigns with audience previews, school-branded rendering, saved **drafts** that can be queued later, and per-recipient delivery history
- Email log with statuses and one-click retry; failed sends surfaced on the dashboard

## Trials & member portal

- Public trial-booking page at `/book` — for yourself or a child (guardian details captured), rate-limited, honeypot-protected and pending-state safe, creates a trial student with a chosen class
- A lead pipeline (New → Contacted → First class → Converted/Lost) in List or Board view with guarded transitions, quick stage actions and live stage filters; the Convert sheet can enroll into a plan and create the first invoice
- Follow-up due callout for stale First class leads, automated follow-up emails, booking confirmations, and conversion stats
- Staff-emailed magic links (hashed tokens, 30-day expiry) to a member portal with six URL-backed tabs: **Overview** (next class, actionable **needs attention** checklist, simplified progress, account summary), **Classes** (next class detail, upcoming classes and calendar download), **Progress** (belts and recent attendance), **Billing**, **Documents** and **Details** - plus digital signing, PDF downloads, self-service contact updates, email preferences, and a household child switcher that remembers the last child viewed

## Learning portal

- Invite-only member accounts (password, SSO, magic link) with a separate learner session, linked to a student or household; standalone member portal sign-in at `/portal/sign-in`
- Optional learning-content toggle in Admin → General: turns off Admin → Learning and the learner curriculum while member portal accounts, invites, magic links and sign-in stay independent
- A managed, rank-gated page tree/menu with draft/publish, images, unlisted YouTube videos, per-student grants, menu-health and schedule-readiness warnings, and a guided **Get started** checklist
- Page **Version history** with validated restore of content, rules and grants; a **Learners** onboarding tab with batched access overview, search/filters, account actions and a deliberate invite sheet (recipient choice, copyable link when SMTP is missing or fails)
- Staff **Preview** opens a page as a selected student and explains visible/locked/hidden status from real data; **Why visible?** and **Try other states** help authors verify access
- Learner **Previous / Next** navigation between visible unlocked pages in menu order, a per-child **Continue** resume card, search across visible unlocked lessons, and an in-page table of contents on long articles
- A derived class schedule page with weekly timetable, upcoming sessions, and `.ics` download

## Analytics

- **Range presets** (30 days / 90 days / 12 months) and location scope shared by KPI cards, charts, at-risk list, table, and CSV export; each KPI shows a delta against the previous equal-length period
- Overview counters, weekly attendance trend with location filter, and monthly recorded revenue
- At-risk retention list surfacing students whose training has lapsed
- Members-per-location breakdown
- **Reports** with URL-backed **Attendance / Revenue / Celebrations** tabs and counts, window/location filters, print-friendly layout, CSV exports, per-student attendance rates, birthdays & training anniversaries (including birthday wishes), revenue by plan with estimated monthly recurring revenue, and an **Outstanding balance** card

## Documents & consent

- A **school-managed set of versioned agreements** — the seeded privacy
  notice, informed consent, and safety expectations are placeholders;
  add/rename/disable/delete documents under Admin → Documents. Saving an
  edit creates a new version and requires members to re-sign
- Digital signing through the member portal (confirmation + typed name, date recorded) with a staff-recorded paper fallback and printable branded forms
- **Compliance matrix** — every active/trial member × enabled agreement with signed / re-sign required / unsigned status cells, version context, filters, CSV export, inline paper-signature recording, and bulk “Remind selected” reminders (SENT dedupe, failed attempts retry manually; scheduler retries failures up to a bounded count)
- Optional scheduler agreement reminders and an optional check-in gate
- Health & medical section on the student record (medications, conditions, injuries) gated by a dedicated PHI permission
- **Incident reports / accident book** — dated, severity-rated incidents optionally linked to a student and location, with summary stats, search/severity/location/status filters, structured detail view, audit timeline (logged/updated/closed/reopened), required closing note, closing-note CSV export, and a per-student history

## White-label branding

- **Your organization name** across the staff shell, browser titles, public booking page, member portal, check-in screens, PDFs, and the `{{appName}}` token in email templates
- **Light and dark logo variants** — the app switches automatically with the theme, including login and public pages; emails use your primary logo or the dark variant on a dark plate
- **Your colours and layout** — primary/secondary colours, corner radius, and content width for the staff UI; brand colours apply to the light theme, while dark mode keeps its contrast-tuned palette
- **Your booking copy** — replace the public booking headline and description; the dojo name sits above it automatically
- **Email identity** — From name/address, email logo, and fully editable subject/body templates
- **Branded PDFs** — organization name and primary logo on invoices, report cards, attendance sheets, and printable agreements; invoices also use the primary accent colour for status
- **Custom domain** — deploy behind your own hostname and set `APP_URL`; TLS and routing live at the reverse proxy
- **Clear boundaries** — runtime white-labeling, not arbitrary CSS/HTML injection; the source repository and docs remain Mitch‑Dojo, under AGPL-3.0

## Languages

- **Twelve languages** ship today: English, Spanish, Portuguese, French, German, Italian, Japanese, Korean, Chinese, Arabic, Hindi, and Russian
- A school-wide default in Admin → General, plus a per-device selector; switching is a soft refresh that keeps unsaved form values
- Staff UI, auth screens, public booking, member portal, QR check-in, automated emails, and PDF labels are translated
- Authored content — email templates, agreement documents, plan/course names, notes, custom role names — stays exactly as written
- PDFs bundle Noto Sans families for Latin/Cyrillic, Arabic, Devanagari, and Japanese/Korean/Simplified Chinese; Arabic/Hindi shaping and Arabic RTL pagination are best-effort
- The ten languages added after English/Spanish are initial machine-assisted translations; native review is welcome

## Platform

- **Admin home** — a permission-filtered landing page with a searchable settings directory, live status hints, setup checklist, health summary, and recent activity; **Health** adds diagnostics, storage/DB/SMTP/scheduler checks, and copyable support details
- **Global navigation** — header **Create** menu, `Ctrl/⌘+K` or `?` command palette (pages, admin sections, create actions), and single-key create shortcuts **S / C / P / I**, safely ignored while typing or inside dialogs/sheets
- **Single sign-on** — Microsoft Entra ID, Google, or any OpenID Connect provider; first sign-ins auto-provision passwordless accounts; SSO-only mode with a break-glass recovery URL that stays valid until used or replaced
- **RBAC** — three seeded system roles (Admin, Trainer, Viewer) plus custom roles over 28 fine-grained permissions (incl. learning portal and PHI-gated medical visibility); gated controls are hidden, never greyed out
- **Staff profile** — separate **Account** and **Password** cards plus read-only **Role & access** and **Session** cards
- **Audit log** — every state-changing admin action logged, with retention pruning
- **Dual-mode database** — PostgreSQL server or embedded PGlite; one schema, one migration set, a single environment variable to switch
- **Scheduler** — built-in 5-minute job runner (sessions, invoices, holds, campaigns, reminders, pruning, orphan-file sweep) or trigger it externally via a secured cron endpoint
