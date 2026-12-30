# Users & Roles

Staff accounts and the roles that gate them.

## Users

Under **Admin → Users** (`users:manage`):

The Users, Roles and Audit log pages share an access-management tab bar (counts shown where available), with each page styled as a filterable list/table rather than a separate admin silo.

- The page opens with summary cards: total staff accounts, active, disabled, and roles in use (with the role names assigned).
- The staff table lists each account's name/email, role, active/disabled status, added date and a contextual **Edit** action opening the account sheet. Your own account carries a **You** badge.
- Search (name/email) and the **Status** filter (All / Active / Disabled) are URL-backed (`q` and `status`); an invalid `status` value degrades safely to all statuses.
- A **Permissions come from roles** callout explains role inheritance and links to Roles when you have `roles:manage`; a **Safety rules** callout explains that deleting a user preserves the audit trail as "Deleted user", that you cannot disable or delete your own account, that the last user with settings access cannot be disabled, deleted, or moved to a role without it, and that you can only manage accounts whose permissions are within your own permission set.
- Create users with email + password (bcrypt, 12 rounds) via the **New user** sheet.
- Assign any role whose permissions are within your own permission set; roles outside your scope are hidden from role pickers and refused by the server.
- **SSO vs local** - every account shows an **SSO** or **Local** badge. SSO-only accounts (created by [single sign-on](./sso)) have no local password; password reset is only offered for local accounts.
- The account editor sheet (stay-open actions, explicit **Cancel** / **Done** sticky footer, focus returns to the Edit button) groups actions into bordered sections with helper copy: **Role** (change role saves separately and updates effective permissions), **Access** (enable/disable sign-in; hidden for your own account with a self-protection note), **Sign-in method** (local password reset with confirmation, or SSO note), **Access preview** (effective permission groups and counts computed live from the selected role), and **Danger zone** (delete, hidden for your own account). Your own account is marked **You** in both the table and sheet header.
- Break-glass emergency sign-in URLs are managed on the **Sign-in & SSO** page in a warning-highlighted security panel, not duplicated on the Users page.
- **Disable** a user instead of deleting: disabled users can't log in (SSO included) but keep audit history readable.
- **Deleting** a user preserves the audit trail — their past actions are attributed to "Deleted user" rather than cascade-deleted. History is never lost.
- Password resets: users self-serve from the login page (rate-limited; the password-reset email uses built-in copy, not the editable templates). An admin password reset or self-service password change invalidates all existing sessions for that account, so they must sign in again.
- **Self-service profile** (`/profile`, requires `profile:view`): staff edit their display name and change their own password in separate cards with independent feedback; local accounts may also change their own email by confirming their current password (which then signs them out to re-authenticate), while SSO-managed emails stay read-only. Changing a password also invalidates existing sessions. A read-only **Role & access** card shows the role badge and permission count or **All features** (with an **Open Roles** link only for `roles:manage` holders), and a **Session** card shows the signed-in identity, last sign-in from the latest `LOGIN` audit entry, and **Sign out**. See [RBAC & Roles](../user-guides/rbac#your-own-profile).

## Roles

Three **system roles** are seeded on first run and cannot be deleted: **Admin** (all 28 permissions), **Trainer** (floor operations), **Viewer** (read-only). See [RBAC & Roles](../user-guides/rbac) for the full catalog.

Custom roles (`roles:manage`) pick a subset of the permissions held by the acting user (an Admin holds all 28):

1. Click **New role**.
2. Name it, describe it, tick the permissions.
3. Assign it to users.

Role cards show the role description, user count, a **System** badge for seeded roles, and permission-group coverage chips (full or partial with counts). The role editor sheet keeps the per-group select-all and global **Select all permissions**, and adds a live **Search permissions** filter over permission labels, keys and group names (a group-name match shows the whole group). Only permissions the acting user already holds are selectable; roles carrying permissions outside that set are read-only and cannot be edited, duplicated, or deleted. **Delete** only appears for custom roles with no assigned users — custom roles still in use show an inline "In use — reassign users before deleting" note instead, matching the server guard. **Duplicate** copies a manageable role (including system roles within your own permission set) into a new editable custom role. A seeded-roles callout on the page explains the same rules: **Admin** always keeps every permission and is read-only; **Trainer** and **Viewer** start from the shipped defaults and can be granted extra permissions, but removed defaults are restored automatically at server boot (customisation is additive-only); duplicate any manageable role to create a custom copy.

Role edits are audited; permission changes take effect on the user's next page load.

At every server start, any missing shipped default permission for a system role is added back (union only — nothing is revoked) — so new permission keys (e.g. `incidents:manage`) appear on Admin/Trainer/Viewer without a manual reseed, and removing a shipped default from Trainer or Viewer does not stick across a restart. Custom roles are never touched; grant new keys to them or remove unwanted defaults by hand. To create a role without a shipped default, duplicate a role into a custom copy.

## First-run setup

The very first visit walks through **Create your admin account** — the page explains that it appears once, when no staff users exist yet, and that it creates the owner Admin account. Password rules are shown inline (12–200 characters, with a mix of letters, numbers and symbols recommended), and a successful setup signs the new administrator in automatically and lands on the dashboard. Once any user exists the setup page redirects to the staff sign-in page.

## Staff sign-in screens

The staff auth screens (`/login`, `/setup`, `/forgot-password`, `/reset-password`) share one centered branded card with the school mark, language switcher and a single page heading. **Staff sign in** greets returning staff ("Welcome back. Sign in with your staff account or school identity provider."); configured SSO providers sit above the local email/password form, followed by **Forgot password?**. Validation, success and error feedback use the shared `InfoCallout` style on every step. When the local form is revealed through a **break-glass URL**, a visible notice explains that the local sign-in is shown for this one-time visit only and that the URL is consumed after a successful local sign-in. Password hints on setup and reset state the 12–200 character range inline.
