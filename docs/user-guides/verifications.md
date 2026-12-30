# Trainer Verifications

Track the credentials your instructors need — a working-with-children check (Blue Card / WWCC), first-aid certificate, coaching accreditation, insurance, and anything else. The feature is **fully school-managed**: you define the types, so the same set works in any state or country. Nothing is hard-coded.

## Set up the types (Admin)

Under **Admin → Verifications** (`settings:manage`) add a **type** for each credential you want to track:

| Field | Meaning |
|---|---|
| **Name** | What it's called in your jurisdiction, e.g. "Working with Children Check" |
| **Description** | Optional helper text |
| **Default validity (months)** | Optional; quick reference when recording |
| **Required for all trainers** | Counts towards "missing" for every active trainer when the type is active (inactive trainers and disabled types are excluded from readiness) |
| **Records should carry an expiry date** | Reminder hint |
| **Active** | Inactive types are hidden from trainer records |
| **Sort order** | Lower numbers appear first in the types table and trainer forms (new types are appended automatically) |

The types table shows Type, Required, Expiry date, Validity, Records, Status, Order and row actions (Edit, Enable/Disable, Delete). Side cards beside the table explain **How verification types work** (Required types count as missing until recorded, expiry prompts, default validity) and **How records behave**: one current record per trainer and type, renewing replaces the current record (history stays in the audit log), statuses are Valid / Expiring / Expired / Missing derived from the expiry date, records expiring within 60 days count as Expiring, and scanned documents may be PDF, PNG or JPG.

Types with records against them can be **disabled** but not deleted — disable to retire a type without losing history. When records exist, the Delete action is replaced by an inline explanation that the type can only be disabled.

## Record a verification (Trainers)

Open **Trainers**, click a trainer's **Edit** (or the direct **Verifications** action, which opens the editor sheet scrolled to the verifications section) and use the **Verifications** section. Each active type shows its status and relative expiry (for example "expires in 40 days" or "expired 12 days ago"); the row action is **Add** when nothing is recorded, **Renew** when a record is expired or expiring soon, and **Edit** for a current record. Clicking it opens the record sheet to enter:

- **Reference / number** (e.g. the card number)
- **Issued** and **Expires** dates
- **Document** - a scanned card or certificate (PDF/PNG/JPG; replaces any previous file); an uploaded file can be downloaded from the verification row
- **Notes**

Staff-account lookup is optional: while options are loading or fail to load (use **Retry** to reload), **Create trainer** and **Save** stay available, the account picker is disabled, and an existing linked account is preserved through a hidden field so saving can never clear the link; a new trainer can still be created unlinked. The save/cancel footer is sticky while the sheet scrolls, and deleting a trainer warns that courses stay in place with no trainer assigned while audit history is preserved.

One current record is kept per type; renewing overwrites it, and the [audit log](../configuration/audit) preserves the change history. The Trainers roster opens with a **readiness banner** summarising **active** trainers who need verification attention (counts of expired, expiring, and missing **required** active credentials) and a clickable action that filters the roster to just those active trainers. **Optional** credential types keep their status chips and detail rows (including expiry), but never count toward the banner or the "needs attention" filter; disabled types are retired and ignored by readiness/badges. Inactive trainers keep their cards and chips but are excluded from the readiness totals and the needs-attention filter. The roster also has URL-backed, validated filters for search, trainer **status** (active/inactive) and **verification state** (needs attention, expired, expiring, missing, up to date), plus a **Verification types** link to Admin → Verifications for roles with `settings:manage`.

Trainer cards show email/phone, bio, active/inactive state, the linked staff account email (or "No linked account"), course count, summary badges and a per-type verification status chip for every active verification type. Each card has a direct **Verifications** action that opens the trainer editor scrolled to the verifications section; roles without `classes:edit` see the roster read-only.

## Status

Status is computed from the expiry date, never stored, so it can't drift:

| Status | Meaning |
|---|---|
| **Valid** | No expiry, or expiry in the future |
| **Expiring soon** | Within the reminder window (default 60 days) |
| **Expired** | Past the expiry date (the credential stays valid through its expiry calendar day in the school's local timezone) |
| **Not recorded** | No record for an active type |

## Reminders

Under **Admin → Communication** enable **Verification reminders** and set how many days before expiry to remind. The scheduler emails the **trainer** (their Trainers-page email) about each expiring or expired credential on an **active** credential type (disabled/retired types are skipped), then **repeats weekly** until the record is renewed; recording a renewal with a new expiry restarts the window. When a trainer has no email, the reminder goes to the **fallback recipients** configured on the same page instead. The email copy is editable under [Admin → Templates](../configuration/templates) (`{{trainerName}}`, `{{verificationName}}`, `{{expiryDate}}`, `{{appName}}`).

## Permissions

Trainer records use the existing class permissions — `classes:view` to see them, `classes:edit` to record/remove. Managing the **types** lives in the Admin area behind `settings:manage`.
