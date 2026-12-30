# Memberships & Payments

Plans, enrollments, invoices, and manual payment recording. Online gateways (Stripe/SEPA/PayPal) are a planned later phase â€” recording payments by hand covers how most small dojos actually bill.

## Plans & enrollments

A **plan** defines a recurring membership - name, price, and billing period (e.g. "Kids monthly - $95/month"). Students **enroll** in a plan from their record; the enrollment drives invoice generation. A student can hold more than one plan enrollment (for example a monthly class plan plus a one-off uniform item); the sheet enrolls one plan at a time, and enrolling in an already-held plan reports that they are already enrolled. The **Enroll in plan** sheet shows selectable plan cards (price, period, recurring/one-off, attendance-gated badge) and explains the real billing schedule: enrolling itself creates **no invoice**; a recurring enrollment sets the next invoice date to the start date, and when the scheduled billing run generates that invoice it is dated the start date and due after your invoice due-days term (then the cycle advances). Monthly, quarterly and yearly cycles keep the start day as their anchor, so a cycle clamped to a shorter month (for example the 31st billing on 28 February) returns to the original day in the following month (31 March) instead of drifting. The billing preview shows the first invoice amount (plan price plus tax) and, for recurring plans, an invalid/blank start date asks for a valid date instead of showing one-off copy. One-off plans never generate recurring invoices and show their amount as the first invoice amount (billed manually). The sheet also warns when the student has an overdue or suspended balance and explains how **Pause enrollment** stops billing later (a hold can carry a resume date, at which it resumes automatically, or be resumed manually). Start dates must be valid calendar dates.

The page opens with a summary strip: **Est. MRR** (normalised monthly value of active recurring enrollments), **Active members** (distinct students on active recurring plans), **Paused holds** (with the nearest resume date) and **Outstanding** (open-invoice balance plus overdue count). Below the plans table, **Next billing run** shows whether auto-generation is on, the invoice due window, and the next enrollments due with their amounts.

The **New plan** / **Edit** sheet explains the consequences of each plan type (recurring generates invoices each period with an optional attendance-gated toggle â€” first invoice after enrolling always bills; one-off hides period/gate and is billed manually), shows a live plan preview card (name, description, active/inactive badge, type/period/price and gated hint), lets you set the **Active** toggle when creating or editing (persisted), and validates fields inline. Plans with any enrollment (active or historical) show why delete is unavailable so you disable them instead.

Every plan â€” recurring or one-off â€” shows **Disable**/**Enable**; inactive plans stay visible with an **Inactive** badge so you can re-enable them. **Delete** is only offered when a plan has never had any enrollments - plans with active or historical enrollments show a disabled Delete with the reason and must be disabled instead (the server enforces the same rule).

### Charge only with attendance

Some plans bill whether the member trains or not; others should only charge when the member actually turned up. The plan's **Charge only with attendance** checkbox (edit the plan) makes recurring invoices **attendance-gated**:

- Each cycle, the invoice generates only if the member has at least one **trained session** (Present or Late) since the previous invoice.
- No attendance â†’ the cycle is **skipped, not charged** â€” and billing simply resumes at the next cycle date once they train again.
- The **first invoice** after enrolling always bills (the dojo chose to enroll them; there's no previous period to check). **Existing active enrollments on a one-off plan that is switched to recurring while Charge only with attendance is on are the exception** â€” their first invoice lands on the next cycle date after the switch and their gate is anchored at the switch date, so members are billed for the first post-switch cycle only when they trained during the period since the switch.
- Plans with the flag show an **Attendance-gated** badge on the plans table, and the student's enrollment card shows an **Only if trained** badge.
- The setting applies to **future cycles** â€” invoices already generated are untouched. Turning it on for an existing plan starts gating from the next cycle.

When a cycle is skipped, nothing is charged for it and no invoice exists to pay; the manual **Generate now** button reports how many cycles were skipped, and the scheduler logs the same.

## Pausing a membership (hold)

Injured, travelling, or taking a break? **Pause** an enrollment from the student's record instead of ending it. A paused membership:

- **Stops billing** â€” no invoices are generated while it's on hold.
- Can carry an optional **reason** and a **resume date**; when that date arrives the scheduler resumes it automatically, or you can **Resume** manually.
- **Never back-bills** â€” resuming moves the next invoice to the resume date (a hold that spanned a due date simply skips that cycle).
- **Ended is final** â€” only paused enrollments can be resumed, and an ended membership cannot be paused or resumed.

## Importing enrollments

**Memberships â†’ Import** bulk-enrolls existing students from a CSV (requires `memberships:edit`). Columns: `Email, FirstName, LastName, Plan, StartDate`:

- Match the student by **Email**, or by **FirstName + LastName** when no email is given.
- **Plan** must match an existing plan name exactly.
- **StartDate** is optional (YYYY-MM-DD); blank = today, while a non-blank invalid date is reported as a row error in both preview and commit.
- Students already enrolled on that plan are skipped - the import never duplicates.
- The result reports how many were created and lists the first few rows that had problems with their row numbers. Enrollment import is all-or-nothing: if any valid row fails during commit, the entire batch is rolled back, no enrollments are created, and the file must be corrected and retried.

## Invoices

Invoices live at **Memberships â†’ Invoices**, with a direct **Invoices** entry in the sidebar's Management group. With auto-generation on ([Memberships settings](../configuration/memberships)), the scheduler generates invoices for active enrollments on each billing cycle:

- **Due date** â€” configurable window after generation (default 14 days).
- **Tax / GST** â€” when a rate is set in [Memberships settings](../configuration/memberships), new invoices include a tax line (subtotal, tax, total). The rate is captured at creation, so later changes don't alter issued invoices.
- **Location tagging (optional)** â€” tag an invoice to a location for per-location revenue on the Analytics page. Recurring invoices stay school-wide and count only towards "All locations".
- **Void** â€” voided invoices stay visible with a `VOID` status; they are never deleted. An invoice with recorded payments cannot be voided â€” delete its payments first.

## Invoices list

The invoices list opens with an **Overdue** callout (total balance, members affected, oldest overdue days) when anything is past due. **Status tabs** â€” All, Open, Overdue, Paid and Void â€” show live counts and work as URL filters alongside search and location, preserving the other filters. **Export CSV** downloads the invoices matching the current filters (requires `memberships:view`).

Each open invoice row offers **Record payment**, **Send reminder**, **PDF**, and **View** actions. **Send reminder** emails the student (or guardian fallback) using the school's Payment reminder template and requires SMTP to be configured; it is audit-logged. Manual reminders use their own log namespace (`payment-manual:â€¦`), so sending one never consumes the scheduler's due-soon or overdue reminder keys and those automated reminders still fire on schedule.

## Manual invoices

**New invoice** on **Memberships â†’ Invoices** composes a manual invoice not linked to a recurring enrollment. Pick a student from the searchable student picker (optional location), set the **issue date** (defaults to today) and **due date** (defaults to issue date + your invoice due-days setting; it tracks the issue date until you edit the due date manually), and build one or more **line items** (description, quantity, unit price - add/remove rows, max 50 items, quantity 1-999). Selecting a plan fills a line item from its current price, and **Copy from plan** prefills from the selected student's active plan when one exists (or the selected plan). The live invoice preview shows billed-to, dates, lines, subtotal, tax and total; **Create invoice** shows the total in its label. Invoice numbers are assigned automatically, tax rate/label are snapshotted from Membership settings at issue time, and validation errors appear inline on the failing field/row (including the location field) and focus jumps to the first invalid field.

## Recording payments

Open an invoice (click its **#** or the **View** button on the list) and record a payment: amount, date, and an accessible segmented method radio group (cash, transfer, terminal, other). The **Record payment** sheet shows the invoice total, amount already paid and remaining balance, offers quick **Full balance**, **Half** (rounded down to exact cents so it can never exceed the balance) and **Other** amount choices, and previews the balance/status after payment. The reference field is optional for cash/card/other but **required for bank transfers** (label, help and required state switch for bank transfer; server- and client-validated, max 120 characters); recent payments are listed in the sheet, including when opening it from the invoices list. The invoice's balance updates and its status reflects paid/partial/overdue. Full payment history is kept on the invoice, and **Download PDF** produces a branded, printable invoice (line items, payment history, balance due). Deleting a payment from the invoice removes it permanently, restores the invoice balance/status, and is audit-logged against the payment with its invoice reference; deletion is refused on void invoices.

### Recording several at once

When a batch of members pays the same way (e.g. ten people paid cash at the desk), use **bulk payment**:

1. On **Invoices**, tick the checkboxes of the open invoices (use the header checkbox to select all on the page). Only OPEN invoices with a remaining balance can be selected; the sticky selection bar shows the count.
2. Click **Record payment**.
3. Choose the method and date (segmented method radios; a bank transfer requires a reference, matching the single-payment rule), then confirm.

Each selected invoice is settled for its **full outstanding balance** - a part-paid invoice is topped up to zero. Already-settled invoices are skipped. Every payment is audit-logged individually.

The same selection bar offers **Send reminder** to email every eligible selected invoice at once (ineligible or already-settled ones are skipped and reported).

::: tip Partial payments
Record multiple payments against one invoice â€” a deposit now, the rest next week. The balance and status track each one.
:::

## Overdue handling

| Setting | Default | Effect |
|---|---|---|
| Payment reminders | on, 3 days before due | One email when the invoice enters the due-soon window |
| Overdue reminder | after 7 days overdue | One more email past the threshold |
| Check-in suspension | after 30 days overdue | Refuses QR check-in until the balance is cleared (0 disables) |
| Agreement gate | off | When on, QR check-in is also refused while an agreement is outstanding (staff marking is never blocked) |

Every generated invoice is also visible to the student in their [member portal](./member-portal) with the current balance.

## Invoice detail

Opening an invoice shows the document (Billed to, line items with quantity and unit price, and payment history) beside a sticky summary rail on desktop. The rail keeps the balance due, status, due date, payment progress bar, totals, and actions together: **Record payment**, **Send reminder**, **Download PDF** and **Void**. Payment history records the method, reference, recorder, paid date and the time the payment was recorded. Details show who created the invoice; paid and void invoices show an explanatory banner and hide payment actions while keeping the PDF available. A **Next action** callout highlights overdue days and the remaining balance.

## Permissions

| Action | Permission |
|---|---|
| View plans, invoices, payments | `memberships:view` |
| Manage plans, enrollments, record payments | `memberships:edit` |
