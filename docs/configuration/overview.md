# Admin Overview

Everything runtime-configurable lives in the **Admin area**, reached via the gear button in the header (visible only to roles with any admin-area permission). The URL prefix is `/admin/*`; old `/settings` links redirect.

## Admin home (`/admin`)

`/admin` is a real landing page rather than a redirect. It shows:

- **Settings directory** — the same permission-filtered sections as the sidebar, grouped and searchable by name, status hint or keywords (for example "currency" finds Memberships, "SMTP" finds Email), each linking straight to the section.
- **Status hints** from live data on key cards (SMTP configured or not, active verification types, agreement documents, learning home page state, database health, scheduler state, school name).
- **Setup checklist** — school details (name + support email), booking page copy, agreement documents, SMTP email, verification types and a published learning home page, each linking to the page that fixes it. Only items your role can access appear.
- **Health summary** (`settings:manage`) — database probe, storage provider configuration, scheduler enabled state with its last run time, and email delivery configuration.
- **Recent admin activity** (`audit:view`) — the latest audit-log entries with a link to the full audit log.

Everything on the page is permission-filtered; a restricted role (for example a trainer with only learning access) sees only the directory card for the sections it can open, never empty boxes or greyed controls. `firstAccessibleAdminHref` remains available for direct jumps elsewhere in the app.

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

- **No file edits, ever.** Everything on these pages is stored in the database and takes effect immediately. Only deployment bootstrap (secrets, database URL) belongs in the environment.
- **Secrets encrypted at rest.** SMTP and cloud-storage credentials are AES-256-GCM encrypted and never returned to the client.
- **Permission-gated.** Most sections require `settings:manage`; Locations uses `locations:edit`, Users & Roles use `users:manage` / `roles:manage`, Communication & Templates use `communications:edit`, and Audit log / Email log use `audit:view`. Users without the permission don't see the section at all. (Rate-limit and session settings live on the [Sign-in & SSO](./sso) page and are documented in [Rate Limits](./rate-limits).)
- **Audited.** Every change lands in the [audit log](./audit).

## Keyboard access

The command palette (`Ctrl+K` / `⌘K`) jumps straight to the most-used admin sections - General, Appearance, Users, Roles, Templates, Audit, Email log, Scheduling - and includes the permission-gated New student, New trial, New class, Record payment, Log incident and New household create actions. Single-key create shortcuts are ignored while typing (including the rich-text/contenteditable editor) or while a dialog/sheet is open.
