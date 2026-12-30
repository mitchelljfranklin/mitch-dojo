# Analytics

The school's numbers, all on one page (`/analytics`): attendance, revenue, retention, and members per location. The [Dashboard](./dashboard) is the action worklist; this is the overview.

## What's on it

| Widget | What it shows |
|---|---|
| **Control bar** | A sticky range preset row (30 days / 90 days / 12 months) beside the location filter; the chosen scope drives the KPI cards, charts, at-risk list, per-location table and CSV export |
| **Overview counters** | Active students (with the number joined in range), open trials needing follow-up, collected payments in range (with payment count) and attendance rate (with the number of students rated) — each with a plain-language note and a delta against the previous equal-length period in the same location scope |
| **Attendance trend** | Trained sessions per week (Present + Late) for the selected range and location |
| **Revenue** | Recorded payments per month for the selected range and location |
| **At-risk students** | Active students with no trained session in the last 14 days, ordered worst first, with last-seen date, days away and one-click Open student / Call / Email actions |
| **Members per location** | Student counts per dojo site (narrowed to the selected location) |
| **Insight** | A real-data callout stating how many active students are at risk and the oldest lapse, or that everyone has trained recently |

The header **Export CSV** download uses the active range and location scope; the
**Print** action prints the current scope without navigation chrome.

## Reading the at-risk list

The at-risk list surfaces active students whose recent attendance has dropped off — the students most likely to churn. Each row offers a direct **Open student** link plus **Call** and **Email** actions when a phone number or email (student, falling back to guardian) is on file. Those links and contact actions are shown only when the viewer holds `students:view`; otherwise names are plain text and the overview student/trial links are omitted.

## Notes

- The weekly trend counts **Present** and **Late** attendance — the same basis used for belt eligibility. The solid bar counts **marks**: a member training two classes in a week counts once per class (e.g. a member who trains at two locations), so it can exceed the member count; the second-colour bar shows **unique members** and caps at your member count.
- Revenue counts recorded payments, not invoiced amounts, so the chart reflects money actually received.
- KPI deltas compare the selected window and location scope with the immediately preceding window of the same length (new joins/trials, collected payments, and attendance rate); they are computed from stored records, not estimates.
- Invoices may be tagged to a location for per-location revenue; recurring invoices stay school-wide and count only towards "All locations".

Requires the `analytics:view` permission. All roles except administration-only custom roles have it by default.
