# Incident Reports

The accident book: a dated record of injuries and incidents on the mats, optionally tied to a student and a location, so you have a defensible record if anything is questioned later.

## Logging an incident

Open **Incidents** (sidebar → People) to see the accident book, then click **Log incident** to open the report form:

| Field | Notes |
|---|---|
| **Title** | A short, searchable label (e.g. "Ankle sprain during sparring") |
| **Date** | When it happened (may be back-dated) |
| **Time** | Optional time of day (wall-clock, shown beside the date when set) |
| **Reported by** | Read-only — taken from the signed-in staff account |
| **Severity** | Selectable cards (radio group with arrow-key, Home and End navigation): **Minor** (First aid / no time off), **Moderate** (Treatment / modified training) or **Serious** (Medical referral / urgent) |
| **Student** | Optional searchable student picker — leave as "No student" for a visitor or a facility issue |
| **Location** | Optional |
| **What happened** | The free-text account |
| **Injury** / **Treatment given** / **Actions taken** | Optional follow-up detail |
| **Medical attention required** | Highlighted priority toggle; flags the incident for follow-up |

The sheet shows a confirmation after saving and swaps the submit action for **Done**; saving logs the incident as **Open** and refreshes the register. Incident details remain gated by `incidents:view` / `incidents:manage` and creation writes an audit entry.

Reports are **Open** until you close them. The register summary shows **open incidents** (with the serious count), **medical attention required**, **total this month** and **closed**, plus a severity mix (Minor / Moderate / Serious). Status chips (**Open / Closed / All**) carry live counts, and the filter bar adds URL-backed, validated filters for **search** (title, description, student or location), **severity** and **location** (`?status=OPEN&severity=SERIOUS&locationId=...&q=...`); changing one preserves the others. Every row shows the occurrence date and time (when set), title with a **Medical attention** badge, student, location, severity, status and **Reported by**, with a **View** action. **Export CSV** downloads the filtered register with the full report fields — including the closing note and closed timestamp — and **Print** prints the current filtered view. Each student's record shows a card of incidents logged against them (visible to anyone with `incidents:view`).

## Report detail

Open a report to see a structured read-only view: **What happened** is kept separate from the **Injury & treatment** block (injury, treatment given, medical attention required, actions taken), followed by the **Audit timeline** of logged/updated/closed/reopened events with actor and time (the latest 100 entries, oldest first). The side panel shows the occurrence date and time, severity, status, reporter, a link to the student record, and the location with its address. **Print** opens the browser print dialog. Staff with `incidents:manage` can switch into **Edit report** (`?edit=1`) via the header toggle.

## Closing and deleting

When a report is resolved, **Close incident** opens a confirmation sheet that requires a **closing note** (up to 2000 characters). Closing records the resolution date, the closing note, and the acting user (via the audit log); an already-closed report cannot be closed again (no duplicate audit entry or overwritten note). The closed report shows the closing note with who closed it and when. **Reopen** clears the closing note, logs a distinct **Incident reopened** audit entry recording the transition from closed to open, and returns the report to the register. **Delete** permanently removes it — deletions are audited, and incident editing/closing/reopening/deleting is audit-logged. Closing serious incidents uses the same `incidents:manage` permission as any other report.

## Permissions

| Action | Permission |
|---|---|
| View the accident book and a student's incidents | `incidents:view` |
| Log, edit, close, and delete reports | `incidents:manage` |

Seeded roles: **Admin** and **Trainer** get both; **Viewer** gets view-only. Only staff with `incidents:manage` see the log/edit/close/delete controls.
