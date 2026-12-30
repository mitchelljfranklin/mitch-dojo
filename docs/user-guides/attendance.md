# Attendance & Check-in

Attendance drives everything downstream — belt eligibility, retention analytics, and reminder targeting.

## The attendance browser

**Sidebar → Attendance** lists **every session - past and upcoming** - in one filterable table. The default window covers the last 4 weeks plus the next 2 (today's classes on top); adjust the **from/to dates**, use one-tap **Today / This week / Last 4 weeks / Next 7 days** presets (URL-backed, preserving location, course and status filters; Next 7 days includes today and the following six days), and filter by course name, location, or status. A course-scoped deep link (from a class page) shows a labelled **Scoped to {course}** badge with a clear action that keeps the active date and other filters; typing a course name in the Course field overrides the exact course scope. Opening Attendance also generates upcoming sessions so the future window is populated. The header **Export CSV** action downloads the full attendance history in import-compatible columns (`Date, Course, Email, FirstName, LastName, Status`; requires `attendance:view`).

A **needs marking** banner counts matching sessions from the last 30 days up to today with no attendance recorded (never future sessions) and offers a one-click filter to show just those sessions; by default these are scheduled sessions, and the count respects the active status filter while the filter link uses the same 30-day lookback unless explicit From/To dates are active, which are preserved (clearing the filter keeps those dates too). Cancelled sessions show the break name (or "cancelled manually") instead of a marking action; staff with `locations:edit` get a **View break** link. Each row shows date, time, course, location, trainer, status, a small marked/eligible roster progress bar with trained count, and a primary **Mark attendance** action when the user has `attendance:mark` (otherwise **Open sheet**). Cancelled rows are excluded from marking and offer a read-only sheet (the server rejects saves for cancelled sessions).

## Taking attendance

Open a session from the timetable or a course page. The sheet lists the students training that **course's discipline** — a Judo class does not show the Karate kids. Use **Show everyone here** to widen the roster to every active/trial student at the location for drop-ins (the toggle carries through to the PDF). Saves are re-validated server-side against the selected roster (discipline-scoped, or everyone active/trial at the location when **Show everyone here** is on), so a crafted request cannot record attendance for students outside it (it is rejected with a roster error).

The session page uses a two-column workspace: the roster in the main column with roster search, student photos (the authenticated photo route accepts `students:view` or `attendance:view`), labelled Present/Late/Excused/Absent status buttons, explicit **QR check-in** / **Manual** source tags, **Mark all present**, and a sticky side rail holding the **Session summary** (course, time, location, status), **Attendance health** (live check-in ring, progress bar, trained/roster count and live status counts), optional **Session notes**, a helper copy with a link to the location's public check-in page when configured (requires `attendance:mark` or `locations:edit`), the **Save attendance** action and an **Unsaved changes** indicator that warns before closing the tab or following an in-app link. Unmarked students stay neutral (not counted as absent) until you mark them. Cancelled sessions are read-only, including their notes.

The optional session note is saved with the attendance sheet (max 1000 characters), stored on the session, and included on the attendance PDF. A notes-only save leaves existing QR check-in rows and their source/timestamps untouched; changing a status marks that row as manually updated.

The sheet offers four statuses:

| Status | Meaning | Counts toward belts? |
|---|---|---|
| **Present** | Trained | Yes |
| **Late** | Arrived late, trained | Yes |
| **Excused** | Notified absence | No |
| **Absent** | No-show | No |

- **Mark all present** — set everyone to Present, then adjust the exceptions.
- Saving a sheet with status changes marks only the changed rows as `MANUAL` (unchanged QR check-ins keep their `CHECKIN` source and timestamp).
- **Download PDF** — a branded, printable record of the session: roster with each student's recorded status and the present/trained totals. Reachable from any sheet, however old.

## QR check-in

Each location has a **public, no-login check-in page**. Students (or parents) scan the QR code on arrival, pick themselves from the list, and are marked Present. A class lists only the students training that class's discipline. The standard view uses a centred readable card layout with a two-column roster on wider screens; kiosk mode uses the full edge-to-edge screen, larger typography and touch targets, and a multi-column roster where space allows.

- The page is secured by a **revocable token** - rotate it from the location page if the QR leaks (a poster in a shared hallway, for example).
- Each session card shows a **live checked-in count and progress bar**, and every checked-in student displays the time they were marked (the attendance row's `markedAt`). Each card carries a "Not on this list? Check in at the front desk" note naming the location and discipline for that roster.
- Tapping a name shows an **instant confirmation** and locks that chip while the write is in flight, so a double tap cannot fire twice. If the kiosk check-in and the server race, only the first row is kept.
- Check-ins record `Present` with source `CHECKIN`. Staff can overwrite afterwards; the source becomes `MANUAL`. The kiosk never overwrites an existing staff mark: a staff `Present` or `Late` row shows as already checked in with its recorded time, and a staff `Absent` or `Excused` row is shown pre-marked **Already recorded by staff** and is not tappable. A crafted or stale request is still refused server-side with a "please see the front desk" message.
- **Undo** — a kiosk-created check-in shows an **Undo** action for a short window (2 minutes). The undo is enforced server-side and only removes a `Present` row whose source is `CHECKIN` and whose `markedAt` is inside that window; staff marks and older check-ins are refused. Both check-in and undo are audit-logged.
- Students with overdue invoices past the suspension window are **refused check-in** (configurable; see [Memberships settings](../configuration/memberships)).
- The page follows the school's **Default language** ([Admin → General](../configuration/general)); a selector in the corner switches language for that device and remembers the choice.

::: tip Print the QR
Use **Print QR** in Admin → Locations for a clean printable sheet at `/print/checkin/<locationId>` (or open the edit sheet's QR tools). The check-in URL stays the same until you regenerate its token; regenerating invalidates previously printed codes, so reprint after rotating.
:::

## Kiosk mode

For a tablet at the front desk, the **Kiosk mode** toggle hides the branding chrome, goes edge-to-edge, uses larger responsive padding and typography, and enlarges the roster tiles so students can tap themselves from across the room. It also requests the browser's fullscreen; **Exit kiosk** leaves the mode and exits fullscreen. The mode persists in the URL (`?kiosk=1`) — bookmark it once and the tablet always opens in kiosk mode. The location name stays visible in the page heading throughout, so the tablet always shows which dojo it belongs to.

## Why attendance matters

- **Belt eligibility** — cumulative Present + Late sessions across all courses of a student's discipline (see [Belts & Gradings](./belts)).
- **Retention** — the dashboard's at-risk list is driven by attendance drop-off.
- **Reminders** — class reminders target students who train the course's discipline.

## Permissions

| Action | Permission |
|---|---|
| View attendance and export attendance CSV | `attendance:view` |
| Mark attendance and import attendance CSV | `attendance:mark` |
