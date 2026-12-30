# Templates

Subject and body templates for the nine configurable emails, editable with tokens. System emails (portal links, password reset, invites and test sends) use built-in copy. Also home of the sample-send that proves your SMTP setup works.

## Template list

| Template | Trigger | Editable |
|---|---|---|
| **Class reminder** | Scheduler, N hours before a session | Yes |
| **Payment reminder** | Invoice enters the due-soon window / overdue threshold | Yes |
| **Birthday** | On the student's birthday | Yes |
| **Booking confirmation** | Public booking page submission (to the prospect) | Yes |
| **New-booking alert** | Public booking page submission (to staff recipients) | Yes |
| **Grading invitation** | Staff sends invites for a grading event | Yes |
| **Trial follow-up** | Open trial past the follow-up window | Yes |
| **Portal link** | Staff sends a student or household member-portal magic link | No (built-in) |
| **Agreement reminder** | Scheduler, per outstanding agreement version | Yes |
| **Verification reminder** | Scheduler, per trainer credential nearing expiry | Yes |
| **Password reset** | Staff user requests a reset | No (built-in) |
| **Welcome** | Reserved welcome email | No (built-in) |
| **Test** | The sample-send | No (built-in) |

## Tokens

Tokens work in both subjects and bodies and are replaced at send time. Values are inserted as literal text: subject values stay plain text with line breaks collapsed, while body values are escaped so names and notes cannot inject HTML or Markdown formatting:

| Token | Available in | Value |
|---|---|---|
| `{{appName}}` | All | Organization name |
| `{{studentName}}` | All student emails | First + last name |
| `{{className}}` | Class reminder, Booking confirmation, New-booking alert | Course name |
| `{{classTime}}` | Class reminder, Booking confirmation, New-booking alert | Date and start time (no course name) |
| `{{invoiceNumber}}` | Payment reminder | Invoice number |
| `{{dueDate}}` | Payment reminder | Invoice due date |
| `{{bookingFor}}` | New-booking alert | "Adult" or "Child (guardian: …)" |
| `{{contact}}` | New-booking alert | Email and/or phone the prospect left |
| `{{disciplineName}}` | Grading invitation | The discipline being graded |
| `{{eventName}}` | Grading invitation | The grading event's name |
| `{{eventDate}}` | Grading invitation | The grading date |
| `{{trialDays}}` | Trial follow-up | Days in the pipeline |
| `{{portalUrl}}` | Portal link | One-time magic link |
| `{{expiryDays}}` | Portal link | Days until the link expires |
| `{{documentTitle}}` | Agreement reminder | The agreement needing a signature |
| `{{trainerName}}` | Verification reminder | The trainer's name |
| `{{verificationName}}` | Verification reminder | The credential type |
| `{{expiryDate}}` | Verification reminder | The credential's expiry date |
| `{{resetUrl}}` | Password reset | One-time reset link |
| `{{expiresIn}}` | Password reset | Link validity window |

## Editing templates

The Templates screen groups the nine editable templates by occasion (reminders, booking, grading, agreement) in a picker beside a single template editor. Available tokens are listed for the selected template as click-to-insert chips — clicking one inserts it into the active field (subject or body, shown above the chips) at the cursor, so you never need to type double-brace tokens by hand. A live sample preview renders the current subject and body with the school's real organization name and sample token values. Switching templates with unsaved edits asks for confirmation before discarding them. **Reset defaults** (confirmed) restores every editable template to the built-in schema defaults. The editor saves only the template you are viewing.

## Sample-send

Pick a template in the picker, enter a recipient, and send — the sample uses the **saved** version of the selected template (save edits first), goes out through your configured SMTP with real token replacement, uses the real organization name as `{{appName}}`, and fills sample values for the other tokens. Check the result on the [Email log](./email-log): a `SENT` row confirms the whole pipeline, and a `FAILED` row shows the SMTP error.

::: tip Retry regenerates tokens
Retrying a failed send re-computes tokens from current data — a retried class reminder reflects the session's latest time, and a retried portal-link send issues a **fresh** magic link.
:::

Requires `communications:edit`. Changes are audited.
