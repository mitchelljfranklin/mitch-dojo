# Reports

Operational reports for the dojo: who is training, who is celebrating, and where the money is coming from. Every report exports to CSV.

Open **Reports** (sidebar → Overview). Requires `analytics:view`.

## Tabs, window and scope

**Attendance**, **Revenue** and **Celebrations** are URL tabs (`?tab=`) with
counts and deep links. The control bar sets the report window (30 / 90 / 365
days for attendance; 3 / 6 / 12 months for revenue) and an optional location
filter. The page header and filter bar show the active window and a last-updated
time, and the header **Export CSV** action downloads the active tab with the
same window and location scope (on **Celebrations** it exports both birthdays
and training anniversaries, with a `Type` column distinguishing the rows).
**Print** prints the current tab and hides navigation, tabs and action chrome.

## Attendance rate

Shows each active/trial student's **attendance rate over the selected window**
(default 30 days): sessions **attended ÷ eligible**. A session is *eligible* for
a student when it was held at one of their locations, for one of their
disciplines (the same rule the check-in roster uses) — so a student is never
penalised for classes they were never able to attend. Students with no eligible
sessions show "—".

The school-wide average and score-band distribution are shown above the table;
each row links to the student's record (where a rolling 90-day rate also appears
on the Recent attendance card).

## Birthdays & anniversaries

Two lists for the current month (narrowed by the location filter if active):

- **Birthdays** — each student's birthday day and the age they turn.
- **Training anniversaries** — students who joined in this month a year or more ago, with the number of years.

Each row shows the student's locations and available guardian contact details when the viewer holds `students:view` (otherwise guardian contact details are hidden and the celebrations CSV omits the guardian columns; student names are plain text without record links). The attendance table's student links likewise require `students:view`.
On a student's actual birthday, staff with `communications:edit` can send
**birthday wishes** using the birthday email template when **Birthday emails**
is enabled in Admin → Communication, the student has not opted out, and a
student/guardian email exists. Only a successfully sent email counts as sent
for the year; a failed send is logged and can be retried from the same button,
which reuses the failed log row. Sends are deduplicated once per student per
year and recorded in the audit log. Export either list from its card.

## Revenue

Recorded payments over the selected window (default 6 months; same collection
basis as the Analytics revenue trend):

- **Revenue by plan** — payments grouped by the enrollment plan the invoice belongs to; one-off invoices not tied to a plan fall under "One-off / other".
- **Estimated monthly recurring revenue** — active recurring enrollments, with each plan normalised to a monthly figure (weekly × 52/12, quarterly ÷ 3, yearly ÷ 12). Item plans are excluded (they are not recurring).
- **Outstanding balance** — unpaid balance on open invoices (with the count of open invoices carrying a balance), including invoice tax. The revenue CSV export ends with an `Outstanding` row carrying the open invoice count and outstanding balance for the current open invoices in the selected location scope (open balances are current, so this row is not narrowed by the revenue date window).

The estimate reflects **plan prices × active enrollments**, not invoices actually collected — pair it with the collected figure for a full picture.

Use the **Print** button in the page header for a print-friendly browser printout; per-card CSV exports stay beside each report.

## Exports

| Report | CSV |
|---|---|
| Attendance rates | `/api/reports/attendance-rates?days=30&location=<id>` |
| Birthdays | `/api/reports/celebrations?variant=birthdays&location=<id>` |
| Anniversaries | `/api/reports/celebrations?variant=anniversaries&location=<id>` |
| Celebrations (both lists, header export) | `/api/reports/celebrations?variant=all&location=<id>` |
| Revenue (collected + recurring + outstanding) | `/api/reports/revenue?months=6&location=<id>` |

All routes validate the window/location params and filter by them. CSVs are
UTF-8 with a BOM (so Excel opens them cleanly) and are named with the window and
export date.
