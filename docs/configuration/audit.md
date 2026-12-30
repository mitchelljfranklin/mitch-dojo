# Audit Log

Every state-changing admin action, recorded.

## What's captured

Student edits, role changes, settings updates, payment recording, email retries, logo uploads, check-in token rotations — anything that changes state via an admin action lands in the log with: who, what (action key), which entity, when, and the changed payload.

The action vocabulary is fixed (`AUDIT_ACTIONS`) — every entry is a known, typed action, never free text.

## Using the log

Filter by user, action, entity, and date (the **Filter** button applies the date range; auto-submit selects apply immediately) and clear filters in one click. The log is append-only — entries can't be edited or removed from the UI. Use **Export** to download the current page or all filtered results as a UTF-8 CSV, using the same resolved entity labels shown in the table.

Each row shows the date, user (or **System** for anonymous/system events such as public bookings, portal sign-ins and QR check-ins, or **Deleted user** for staff accounts since removed), a formatted action label, and the entity - linked to its detail page when the entity type has a known route, or shown as plain text (never a dead `#` link) for settings and other entity types without a page. Rows with metadata have a **Show details** toggle in the **Details** column (`aria-expanded`/`aria-controls`) that reveals the metadata as pretty-printed JSON beneath the row. A compact summary of the metadata also stays visible in the entity cell. Entity names are resolved for learning pages, member accounts/invites, households and the other audited record types; when a record has been deleted, its stored metadata snapshot (for example a page title or email) is shown as plain text rather than a dead link. Sensitive free text (incident titles and closing notes, household previous notes) is not written into audit metadata, and any legacy values in those fields are stripped when audit rows are read or exported.

The **Retention** card sits below the log in its own section and is only shown to roles with `settings:manage`.

## Retention

| Setting | Default | Notes |
|---|---|---|
| **Audit retention** | 0 (keep forever) | Days to keep entries; 0 disables pruning |

Pruning runs on the [scheduler](./scheduling). Keeping forever is the default because audit trails are cheap (a row per action) and priceless when you need them.

## Deleting users

Deleting a user does **not** delete their audit entries - those rows point at "Deleted user". System/anonymous events (public bookings, member portal and learner actions, QR check-ins, first-run bootstrap) are recorded with a system actor and display as "System" instead. You always can answer "who changed this?" even after staff turnover.

Permissions: view with `audit:view`.
