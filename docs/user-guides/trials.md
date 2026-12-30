# Trials & Leads

Turn website visitors and walk-ins into trials, then manage them to conversion.

## The public booking page

Your school gets a public trial-booking page at `/book`:

- **No login** — prospects pick a class, enter their details, and submit.
- **Three guided steps** — a visible progress stepper walks through **Choose class → Your details → Review & confirm**. Earlier steps stay editable by going **Back** (or clicking a completed step), and the final **Review & confirm** step summarises the class, who it is for and the contact details before **Book my free trial** submits.
- **Class cards show real availability** - after choosing a location and martial art, matching sessions appear as cards with the course, date, start-end time, coach and either the number of **trial spots left** for that session date (from the weekly slot's capacity) or "Trial spots available" for unlimited slots. Selecting a card marks it **Selected**; a **No preference yet** card lets the prospect leave the class to the dojo. Fully booked classes are shown muted as **Fully booked** with an explanation to pick another highlighted class (and a notice if every matching class is full), while the server still re-checks capacity when the booking is submitted.
- **For yourself or a child** — a dropdown on the details step. In **child mode** the contact fields relabel as *Guardian email/phone* (with an optional guardian name and **relationship to child**), and the entered contact is stored on the child's **guardian fields** — so reminders and portal links reach the family, and staff see the guardian (and their relationship) on the record. One guardian email can book **several children**; only booking the same child twice is flagged as a duplicate. Booking emails are trimmed and stored lowercase so duplicates and reminders match regardless of typed casing.
- **Branded** — your organization name, logo, colours, and editable headline/description ([Appearance & branding](../configuration/appearance)).
- **Multilingual** — the booking page and form ship in twelve languages (English, Spanish, Portuguese, French, German, Italian, Japanese, Korean, Chinese, Arabic, Hindi, and Russian); visitors switch language from the selector in the header, and the choice is remembered in a cookie. The initial language is the school's **Default language** ([General settings](../configuration/general)). Switching keeps anything already typed or selected in the form. The dojo-written headline and description stay exactly as entered.
- **Protected** — rate-limited per IP with a honeypot field against bots.
- **Safe to submit once** — pressing **Book my free trial** locks the form and shows a blocking progress state until the request completes, so a slow or cold container cannot produce duplicate bookings from repeated clicks.
- **Only trial-bookable classes appear** — each weekly training slot on a course has a **Trial bookable** checkbox (on by default). Untick it for classes that shouldn't take new starters (senior-only sessions, for example) and they disappear from the booking page immediately.
- **Capacity per session date** - a weekly slot can optionally cap how many trials may book onto each of its session dates. Once a date is full, that class shows as **Fully booked** (muted) and can't be selected; other dates of the same weekly slot remain bookable, and converting or rejecting a trial frees the spot. Leave the capacity blank for unlimited.
- **Upcoming classes only** — the booking page lists sessions for the next two weeks and drops any of today's classes that have already started.
- Booking creates a `TRIAL` student with the chosen class and lands in the pipeline.

Staff see the booking; the prospect receives a [confirmation email](#booking-confirmations). Staff with configured addresses receive a **new-booking alert email** (toggle + recipients under [Communication settings](../configuration/communication), template under [Templates](../configuration/templates)) — and the **Trials sidebar item shows a badge** with the number of NEW-stage trials, so a fresh booking is visible from anywhere in the app. Follow up by phone or reply manually.

## The pipeline

Open **Trials** to manage leads through five stages:

```
New → Contacted → First class → Converted / Lost
```

- **Guarded transitions** — a trial can't skip stages (no New → Converted), keeping the data meaningful for conversion stats. The one deliberate side door is a manual or bulk **Active** student-status change, which reconciles an open/lost trial straight to Converted (and **Trial** starts/reopens New; **Inactive**/**Alumni** closes an open trial as Lost), as described in the [students guide](./students).
- **List / Board views** — the list stays the default (deliberate deviation from the board-first mockup to preserve existing list workflows and tests); the **Board** toggle (`/trials?view=board`) groups open leads into New, Contacted and First class columns with per-stage counts. Converted and Lost leads stay available through the stage chips and filters rather than extra board columns, because the open pipeline is the board's working set. Stage chips above the list/board show live counts for every stage (`/trials?stage=FIRST_CLASS`). Both views keep the same filters and actions.
- **Enriched rows and cards** — each lead shows its stage, days in the pipeline, booked class date (`trialBookedFor`), last trained date, disciplines and locations, and contact details as clickable `mailto:` / `tel:` links with the contact channel (email or phone) and a guardian marker for child bookings.
- **Quick stage actions** — one click marks a New (or First class) lead **Contacted**, **Reopens** a Lost lead into Contacted, and **Mark lost** asks for confirmation before closing the lead; all transitions are audit-logged. The stage dropdown + Apply handles the remaining direct stage moves (between New, Contacted and First class, and reopening Lost); **Converted** and **Lost** are never dropdown options, so conversion always goes through the **Convert** sheet and losing always goes through the confirmation dialog.
- **Follow-up due callout** — First class leads with no progress for the configured follow-up window (Communication settings → `trialFollowUpDaysAfterJoin`, default 3 days) are summarised at the top with a **Mark contacted** follow-up action that logs the call transition and audit entry. The reference date is the most recent trained attendance, else the booked class date, else the join date — derived only from stored timestamps.
- **Conversion stats** — the side stats show open trials, follow-up due, converted this month and conversion rate across all closed trials (all-time converted vs lost).

## Follow-up emails

Trials that sit too long without converting get one automated follow-up (default: after 3 days; toggle and window under [Communication settings](../configuration/communication), template under [Templates](../configuration/templates)). The countdown starts from the **class the prospect booked** — so the email lands after their trial, not a few days after they submitted the booking. Walk-ins and manually created trials, which have no booked class, count from the day they joined the pipeline.

## From trial to member

Conversion happens at the **First class** stage (guarded transitions keep the pipeline meaningful):

- **Convert sheet** — the **Convert** button on a First-class row converts with the enrollment/invoice flow (there is no dropdown conversion; a manual/bulk Active status change converts plainly as noted above). It opens a richer flow: choose a plan from cards (each shows recurring/one-off, price, period and an attendance-gated badge) or use the plan selector, set the **start date** (required only when enrolling in a plan), and optionally create the **first invoice** in the same step. The preview shows the first invoice amount, due date (start date + your invoice due-days setting) and next billing date; for attendance-gated plans the first invoice still bills immediately and later cycles bill only when the member trained in the previous period. After conversion a structured result confirms the student is active, the trial is converted, and the enrollment and first invoice (with links) that were created; the result stays open (with its links and **Done**) until you close the sheet, and closing refreshes the pipeline so the converted lead leaves the open list. Enrollment and the optional first invoice are created atomically: if either fails, the conversion is rolled back and the trial stays unconverted. Requires `memberships:edit` and an active plan for enrollment/invoicing; without `memberships:edit`, or when no plan is selected, the sheet converts plainly without requiring a start date. Recording the first payment stays a separate step — use **Record payment** on the created invoice (do not combine payment collection into conversion). If the chosen plan was deleted or deactivated before submission, the conversion is refused with a message to pick another plan or convert without enrollment instead of silently skipping the plan.

Conversion through the Convert sheet makes the student active - their attendance, belts, and invoices flow into everything else (eligibility, reminders, portal). Changing a student's status to Active from the Students page (single edit, status form or bulk action) also reconciles the trial to Converted without enrolling or invoicing, so staff can use whichever path matches the situation.

## After booking

The success card (**Booking received!**) shows the booked class safely: the receipt URL carries only the public class id (re-checked against the live class list) and whether a confirmation email was actually sent — never names, emails or phone numbers. The confirmation-email note is display-only (a hand-edited `confirmEmail` query flag can only change what that receipt note shows; it never changes data or sends mail).

- **Add to calendar** downloads a single-class `.ics` from `/api/book/calendar?session=…`; the route only exports sessions that are on the public booking list and is rate-limited.
- **Confirmation note** — "We've emailed a confirmation…" appears only when the confirmation email is enabled and the send actually succeeded; when email is off or the prospect left only a phone number, no email promise is shown.
- **Member portal link** — a short note and **Open the member portal** button for people who already train with the school.

## Booking confirmations

When a prospect books on the public page, they receive a branded **confirmation email** (toggleable under [Communication settings](../configuration/communication), template under [Templates](../configuration/templates)). One email per booking — deduped.

## Permissions

Trials reuse the students permissions: `students:view` to see the pipeline, `students:edit` to work it.
