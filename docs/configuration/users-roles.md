# Users & Roles

Staff accounts and the roles that gate them.

## Users

Under **Admin → Users** (`users:manage`):

The Users, Roles and Audit log pages share an access-management tab bar (counts shown where available), with each page styled as a filterable list/table rather than a separate admin silo.

- Create users with email + password (bcrypt, 12 rounds) via the **New user** sheet.
- The staff table lists each account's name/email, role, active/disabled status, added date and a contextual **Edit** action opening the account sheet.
- Assign any role — a system role or a custom one.
- **SSO vs local** — every account shows an **SSO** or **Local** badge. SSO-only accounts (created by [single sign-on](./sso)) have no local password; password reset is only offered for local accounts.
- Break-glass emergency sign-in URLs are managed on the **Sign-in & SSO** page in a warning-highlighted security panel, not duplicated on the Users page.
- **Disable** a user instead of deleting: disabled users can't log in (SSO included) but keep audit history readable.
- **Deleting** a user preserves the audit trail — their past actions are attributed to "Deleted user" rather than cascade-deleted. History is never lost.
- Password resets: users self-serve from the login page (rate-limited; template editable under [Templates](./templates)).
- **Self-service profile** (`/profile`, requires `profile:view`): staff edit their display name and change their own password in separate cards with independent feedback; local accounts may also change their own email by confirming their current password (which then signs them out to re-authenticate), while SSO-managed emails stay read-only. A read-only **Role & access** card shows the role badge and permission count or **All features** (with an **Open Roles** link only for `roles:manage` holders), and a **Session** card shows the signed-in identity, last sign-in from the latest `LOGIN` audit entry, and **Sign out**. See [RBAC & Roles](../user-guides/rbac#your-own-profile).

## Roles

Three **system roles** are seeded on first run and cannot be deleted: **Admin** (all 28 permissions), **Trainer** (floor operations), **Viewer** (read-only). See [RBAC & Roles](../user-guides/rbac) for the full catalog.

Custom roles (`roles:manage`) pick any subset of the 28 permissions:

1. Click **Create role**.
2. Name it, describe it, tick the permissions.
3. Assign it to users.

Role edits are audited; permission changes take effect on the user's next page load.

When an upgrade adds new permission keys, they are **granted to the system roles automatically at server start** — restart the app and the new keys (e.g. `incidents:manage`) appear on Admin/Trainer/Viewer without a manual reseed. Custom roles are never touched; grant new keys to them by hand if you want them there.

## First-run setup

The very first visit walks through **Create your admin account** — the page explains that it appears once, when no staff users exist yet, and that it creates the owner Admin account. Password rules are shown inline (at least 12 characters, with a mix of letters, numbers and symbols recommended), and a successful setup signs the new administrator in automatically and lands on the dashboard. Once any user exists the setup page redirects to the staff sign-in page.

## Staff sign-in screens

The staff auth screens (`/login`, `/setup`, `/forgot-password`, `/reset-password`) share one centered branded card with the school mark, language switcher and a single page heading. **Staff sign in** greets returning staff ("Welcome back. Sign in with your staff account or school identity provider."); configured SSO providers sit above the local email/password form, followed by **Forgot password?**. Validation, success and error feedback use the shared `InfoCallout` style on every step. When the local form is revealed through a **break-glass URL**, a visible notice explains that the local sign-in is shown for this one-time visit only and that the link is consumed after use. Password hints on setup and reset state the 12-character minimum inline.
