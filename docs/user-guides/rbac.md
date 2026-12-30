# RBAC & Roles

Mitch‑Dojo uses **permission-based** access control, not "is authenticated" gating. Three system roles are built in, and admins can create custom roles with any combination of the 28 fine-grained permissions.

## Permission Catalog (28 Permissions)

### Students (5)

| Permission Key | Description |
|---------------|-------------|
| `students:view` | View student list and student detail pages |
| `students:create` | Create students (including CSV import) and work the trial pipeline |
| `students:edit` | Edit students, locations on records, send portal links, record agreement signatures |
| `students:delete` | Delete students (removes their photo + attachments) |
| `students:medical` | View and edit health & medical information (PHI) |

### Locations (1)

| Permission Key | Description |
|---------------|-------------|
| `locations:edit` | Create, edit, and deactivate dojo locations; rotate check-in tokens |

### Safety & Incidents (2)

| Permission Key | Description |
|---------------|-------------|
| `incidents:view` | View the accident book and incident reports |
| `incidents:manage` | Log, edit, close, and delete incident reports |

### Classes & Schedule (2)

| Permission Key | Description |
|---------------|-------------|
| `classes:view` | View courses, trainers, and the weekly timetable |
| `classes:edit` | Create/edit courses, trainers, and weekly times; cancel sessions |

### Attendance (2)

| Permission Key | Description |
|---------------|-------------|
| `attendance:view` | View attendance history and sheets |
| `attendance:mark` | Mark attendance and take check-ins |

### Belts & Gradings (2)

| Permission Key | Description |
|---------------|-------------|
| `belts:view` | View disciplines, ladders, and progression pages |
| `belts:edit` | Edit ladders and record promotions |

### Memberships & Payments (2)

| Permission Key | Description |
|---------------|-------------|
| `memberships:view` | View plans, enrollments, invoices, and payments |
| `memberships:edit` | Manage plans/enrollments and record payments |

### Analytics (1)

| Permission Key | Description |
|---------------|-------------|
| `analytics:view` | View the analytics dashboard |

### Communications (1)

| Permission Key | Description |
|---------------|-------------|
| `communications:edit` | Manage reminder settings, email templates, and bulk email campaigns |

### Learning portal (4)

| Permission Key | Description |
|---------------|-------------|
| `learning:view` | View learning pages, menus, preview and version history in Admin → Learning; with `students:view`, also open the **Learners** tab and see student emails in the grant picker. Admin → Learning is hidden while learning content is disabled in General |
| `learning:author` | Create and edit draft learning pages, and restore draft revisions (cannot publish) |
| `learning:manage` | Publish, reorder, delete, restore published revisions, set the home page, edit published pages, and disable/delete member accounts |
| `learning:invite` | Send, manage, copy/revoke member portal invitations (also needs `students:view` for recipient data) |

### Administration (5)

| Permission Key | Description |
|---------------|-------------|
| `audit:view` | View the audit log and email log |
| `users:manage` | Create, disable, and delete users and change roles — only for accounts whose permissions are within your own permission set; you cannot grant permissions you do not hold |
| `roles:manage` | Create, edit, duplicate, and delete roles within your own permission set; cannot grant permissions you do not hold |
| `settings:manage` | Manage the Admin area (settings, storage, SMTP, retries) |
| `api:manage` | Manage API access (reserved for the Phase 12 REST API) |

### Profile (1)

| Permission Key | Description |
|---------------|-------------|
| `profile:view` | View and edit own display name, email (local accounts), password, and see own role & access |

## Default System Roles

| Role | Permissions | Who It's For |
|------|:----------:|--------------|
| **Admin** | 28 (all) | Full platform control. Locked — cannot be deleted or edited. |
| **Trainer** | 16 | Floor operations: students (view/create/edit, no delete) incl. medical visibility, incidents, classes (view), attendance, belts, memberships (view), analytics, learning view/author, profile. No administration. |
| **Viewer** | 8 | Read-only across students, incidents, classes, attendance, belts, memberships, analytics, and own profile. |

The full default sets are: **Trainer** — `students:view`, `students:create`, `students:edit`, `students:medical`, `incidents:view`, `incidents:manage`, `classes:view`, `attendance:view`, `attendance:mark`, `belts:view`, `belts:edit`, `memberships:view`, `analytics:view`, `learning:view`, `learning:author`, `profile:view`. **Viewer** — `students:view`, `incidents:view`, `classes:view`, `attendance:view`, `belts:view`, `memberships:view`, `analytics:view`, `profile:view`.

System roles are seeded on first run and cannot be deleted.

## Custom Roles

Admins can create custom roles under **Admin → Roles**:

1. Click **Create role**.
2. Name the role and write a description.
3. Select the permissions to grant.
4. Assign the role to a user whose permissions are within your own permission set.

Use them for profiles like "Office manager" (students + memberships + communication, no belts), "Front desk" (students, memberships, and `learning:invite` for member portal invitations), or "Committee member" (analytics + views only).

Role and user administration cannot grant permissions the acting user does not hold: a custom role with `users:manage` or `roles:manage` can only manage accounts and roles whose permissions are a subset of its own, and UI controls for out-of-scope accounts/roles are hidden.

## Enforcement

Access control is enforced at every layer:

| Layer | Mechanism | Behavior |
|-------|-----------|----------|
| **Pages** | `requirePermission(key)` | Redirects if denied |
| **Server actions** | `requirePermission(key)` at the start of every action | Rejected if denied |
| **Route handlers** | `requireApiPermission(key)` before any work | 401/403 JSON if unauthenticated/denied |
| **UI controls** | `hasPermission(...)` in JSX | Controls are **hidden**, not greyed out |
| **Sidebar & Admin nav** | Permission-filtered navigation | Sections you can't access don't render |
| **Admin gear button** | Shown only with any admin-area permission | Hidden entirely for floor-staff roles |

> **Hide, don't disable.** A role without a permission simply does not see the control. A Trainer gets a clean floor-operations screen — no write buttons they can't use, no admin nav teasing access they don't have. The same applies to links and contact data: student/class record links only render when the viewer holds the destination view permission, analytics/reports hide student and guardian contact details without `students:view`, and the user menu hides Profile without `profile:view`.

## Practical Examples

| Action | Admin | Trainer | Viewer |
|--------|:-----:|:-------:|:------:|
| View students | Yes | Yes | Yes |
| View incidents | Yes | Yes | Yes |
| Create/import students | Yes | Yes | No |
| Delete students | Yes | No | No |
| Manage locations | Yes | No | No |
| View schedule | Yes | Yes | Yes |
| Edit courses & times | Yes | No | No |
| Mark attendance | Yes | Yes | No |
| Log/close incident reports | Yes | Yes | No |
| Record promotions | Yes | Yes | No |
| Record payments | Yes | No | No |
| View analytics | Yes | Yes | Yes |
| View/preview learning pages | Yes | Yes | No |
| Create/edit draft learning pages | Yes | Yes | No |
| Publish/manage learning pages | Yes | No | No |
| Invite members to the portal | Yes | No | No |
| Edit reminder settings/templates & campaigns | Yes | No | No |
| View audit & email logs | Yes | No | No |
| Manage users/roles/settings | Yes | No | No |
| View/edit own profile | Yes | Yes | Yes |

## Your own profile

Staff whose role includes `profile:view` can open **Profile** (from the user menu; the entry is hidden without that permission) to manage their own account:

- **Account details** — display name and (for local accounts) sign-in email, saved with **Save profile**. A name-only save does **not** ask for the current password. Local accounts may edit their own email, but changing it requires confirming the current password (the form shows a current-password field when the email differs) and then signs you out so the next sign-in uses the new address. SSO-managed accounts see their email read-only with a note to contact an admin. Audited as `UPDATE_PROFILE`.
- **Change password** - independent card requiring the current password and a new 12–200 character password entered twice. On success the three password fields clear and a **Password updated.** status stays visible; errors (such as an incorrect current password) keep what you typed so nothing is lost. Changing a password invalidates existing sessions, so you will be asked to sign in again on the next request. Rate-limited and audit-logged. SSO-only accounts have no local password to change.
- **Role & access** (read-only) — your role badge and either **All features** or the number of granted permissions, with a note that roles are managed under **Admin → Roles** (the **Open Roles** link appears only when you hold `roles:manage`).
- **Session** — who you are signed in as, your **Last sign-in** (the latest `LOGIN` audit entry, or "Not recorded yet" when none exists) and a **Sign out** button.
