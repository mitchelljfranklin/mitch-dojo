# Admin Overview

Everything runtime-configurable lives in the **Admin area**, reached via the gear button in the header (visible only to roles with any admin-area permission). The URL prefix is `/admin/*`; old `/settings` links redirect.

## Admin home (`/admin`)

`/admin` is a real landing page rather than a redirect. It shows:

- **Settings directory** — the same permission-filtered sections as the sidebar, grouped and searchable by name, status hint or keywords (for example "currency" finds Memberships, "SMTP" finds Email), each linking straight to the section.
- **Status hints** from live data on key cards (SMTP configured or not, active verification types, agreement documents, learning home page state, database health, scheduler state, school name).
- **Setup checklist** — school details (name + support email), booking page copy, agreement documents, SMTP email, verification types and a published learning home page, each linking to the page that fixes it. Only items your role can access appear.
- **Health summary** (`settings:manage`) — database probe, storage provider configuration, scheduler enabled state with its last run time, and email delivery configuration.
- **Recent admin activity** (`audit:view`) — the latest audit-log entries with a link to the full audit log.

Everything on the page is permission-filtered; a restricted role (for example a trainer with only learning access while learning content is enabled, or an audit-only role) sees only the directory card for the sections it can open, never empty boxes or greyed controls. When learning content is disabled in General, the Learning section, its status hint and its setup-checklist step are hidden for every role, and `/admin` returns 404 for a role with no other accessible sections. `firstAccessibleAdminHref` remains available for direct jumps elsewhere in the app.

## The 20 sections, in 7 groups

| Group | Sections |
|---|---|
| **Workspace** | [General](./general) · [Appearance & branding](./appearance) |
| **Storage** | [Storage](./storage) |
| **Programs** | [Memberships](./memberships) · [Communication](./communication) · [Documents](./documents) · [Learning](./learning) · Verifications (see [User guide](../user-guides/verifications)) |
| **Email** | [Email](./email) · [Templates](./templates) · [Campaigns](./communication#campaigns-bulk-email) · [Email log](./email-log) |
| **Locations** | Locations (see [User guide](../user-guides/locations)) · [Calendar breaks](../user-guides/classes#calendar-breaks) |
| **Access & security** | [Users & Roles](./users-roles) · [Sign-in & SSO](./sso) |
| **Platform** | [Audit log](./audit) · [Scheduling](./scheduling) · [Health](./health) |

## Principles

- **No file edits, ever.** Everything on these pages is stored in the database and takes effect immediately. Only deployment bootstrap (secrets, database URL) belongs in the environment. Health has a dedicated diagnostics/navigation page at [Health](./health).
- **Secrets encrypted at rest.** SMTP and cloud-storage credentials are AES-256-GCM encrypted and never returned to the client.
- **Permission-gated.** Most sections require `settings:manage`; Locations uses `locations:edit`, Users & Roles use `users:manage` / `roles:manage`, Communication & Templates use `communications:edit`, and Audit log / Email log use `audit:view`. Users without the permission don't see the section at all. (Rate-limit and session settings live on the [Sign-in & SSO](./sso) page and are documented in [Rate Limits](./rate-limits).)
- **Audited.** Every change lands in the [audit log](./audit).

## Keyboard access

The header **Create** menu offers the permission-gated quick-create actions: New student, New trial, New class, Record payment, Log incident and New household (the household action requires `students:view` plus `students:create` or `students:edit`, and Record payment requires `memberships:view` and `memberships:edit`).

The command palette opens with `Ctrl+K` / `⌘K` or `?` (outside editable fields) and searches all destination pages and admin sections plus those same create actions:

- **Create actions** — New student, New trial, New class, Record payment, Log incident, New household
- **Pages** — Dashboard, Analytics, Weekly schedule, Classes, Attendance, Belts & Gradings, Students, Trials, Trainers, Memberships, Invoices, Profile
- **Admin sections** — General, Appearance, Users, Roles, Sign-in & SSO, Templates, Audit, Email log, Scheduling

Only destinations the signed-in role can access appear. Inside the palette, type to filter, use **↑/↓** to move, **Enter** to open, **Esc** to close, and **Tab** to move to the list.

Single-key create shortcuts work outside editable surfaces: **S** New student, **C** New class, **P** Record payment, **I** Log incident. Single-key shortcuts and `?` are ignored while typing in inputs, textareas, selects, or the rich-text/contenteditable editor, while a dialog or sheet is open, and for modified, shifted, or repeated key presses. `Ctrl/⌘+K` still toggles the palette from ordinary inputs, but not from the rich-text editor or an open dialog/sheet. The palette footer also shows the shortcut summary.
