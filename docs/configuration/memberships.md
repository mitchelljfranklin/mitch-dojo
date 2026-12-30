# Memberships

Billing rules for invoices and overdue handling. Plan/enrollment management lives on the [Memberships & Payments guide](../user-guides/memberships); this page is the configuration behind it.

## Settings

| Setting | Default | Range | Notes |
|---|---|---|---|
| **Currency** | USD | ISO 4217 (3 letters) | Display formatting only; money is stored as integer cents. Values are trimmed and uppercased; malformed codes are rejected on save and legacy bad rows read as USD |
| **Invoice due days** | 14 | 0–90 | Days after generation until an invoice is due |
| **Auto-generate invoices** | on | — | Scheduler creates invoices for active enrollments each billing cycle |
| **Suspend check-in after overdue** | 30 days | 0–365 | Days overdue before QR check-in is refused; **0 disables suspension** |
| **Tax / GST rate** | 0% | 0–100 | Percentage added to invoices when they are created |
| **Tax label** | Tax | max 20 chars | Shown as the tax line on invoices (e.g. "GST", "VAT") |
| **Block check-in until agreements signed** | off | — | Refuses QR check-in while a member has an unsigned/out-of-date agreement (staff marking is never blocked) |

The tax rate is applied at **invoice creation** and stored on the invoice (`taxCents` + `taxLabel`), so changing the rate later never rewrites issued invoices. Existing invoices keep the tax captured when they were raised.

## Settings screen

The admin screen groups these rules into **Billing**, **Tax** and **Front-door gate** cards. A **Sample invoice preview** beside the form updates as you edit: it shows the sample plan price, tax (using the current currency, tax rate and tax label) and the due date derived from invoice due days. Consequence callouts appear when a change would turn auto-generation off or lower/disable the overdue suspension threshold compared with the saved values, and **Reset to saved** discards unsaved edits without persisting anything.

## Programme summary on the Memberships page

The Memberships page opens with four figures derived from live data (visible to anyone with `memberships:view`):

- **Est. MRR** - estimated monthly recurring value, normalised from every ACTIVE enrollment on an active recurring plan: weekly plans use `price x 52 / 12`, quarterly `price / 3`, yearly `price / 12`, and monthly stays as-is (each normalised amount rounds to the nearest cent before summing).
- **Active members** - distinct students with an active enrollment on an active recurring plan.
- **Paused holds** - enrollments on hold, with the nearest scheduled resume date when one is set.
- **Outstanding** - remaining balance across all OPEN invoices, with the number of overdue invoices (due date before today and balance remaining).

The **Next billing run** card reflects the **Auto-generate invoices** and **Invoice due days** settings and lists the next active recurring enrollments due, using each enrollment's `nextInvoiceDate`. Inactive plans stay visible on the plans table with an **Inactive** badge so historical plans can be re-enabled; **Delete** only appears for plans with no enrollments at all (past or present).

## How the pieces connect

1. Auto-generation creates invoices for active enrollments (due date = today + *invoice due days*). Plans with **Charge only with attendance** ([plan option](../user-guides/memberships#charge-only-with-attendance)) generate only when the member trained since the previous invoice — the scheduler result reports `generatedInvoices` and `skippedInvoices` (also shown by the manual **Generate now**).
2. A payment reminder fires once when the invoice enters the due-soon window ([Communication](./communication)), using the scheduler dedup key `payment-due:{invoiceId}`.
3. Another reminder fires once it's been overdue for the configured days, using `payment-overdue:{invoiceId}`.
4. Staff can also send a manual payment reminder from an open invoice row or the invoice detail page. Manual sends use `payment-manual:{invoiceId}:{timestamp}` so they never consume the scheduler's keys, require SMTP to be configured, are rate-limited per invoice (rapid repeat clicks are ignored; a failed send can be retried after the short window), and are audit-logged (`SEND_PAYMENT_REMINDER`).
5. Past the suspension threshold, the student's QR check-in refuses until the balance is cleared - the attendance sheet still works for staff.
6. If **Block check-in until agreements signed** is on, QR check-in also refuses while the member has an outstanding [agreement signature](../user-guides/compliance) (unsigned or out-of-date).

Set suspension to 0 if you never want the front door to refuse anyone.

Requires `settings:manage`. Changes are audited.
