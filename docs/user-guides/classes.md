# Classes & Schedule

Courses are the recurring classes you teach; the schedule is their weekly timetable.

## Trainers

Trainers are roster entries — a person who teaches, with or without a login:

- **Trainer without a user account** — guest instructors, assistant coaches. They appear on courses but can't log in.
- **Trainer with a user account** — staff who log in get the seeded **Trainer** role (floor operations; see [RBAC & Roles](./rbac)).

## Courses

Each course belongs to **exactly one location** and teaches **exactly one discipline** (see [Belts & Gradings](./belts)):

| Field | Notes |
|---|---|
| Name | e.g. "Kids Karate — Northside" |
| Location | One dojo site |
| Discipline | Which belt ladder it feeds |
| Trainer | Who teaches it |
| Weekly times | Recurring slots, e.g. Tue 16:00, Thu 16:30. Each slot has a **Trial bookable** checkbox (on by default) — untick it to keep the class off the [public trial-booking page](./trials) (senior-only sessions, for example) - and an optional **Capacity** (max trial bookings for each session date of that weekly slot; blank = unlimited) |

A discipline taught at multiple locations means one course per location, each with its own schedule and attendance. The create/edit form shows a **Live preview** rail (name, location, discipline, trainer, slots, trial-bookable state and capacity), an eligible-roster count for the selected location/discipline, and per-row slot controls: **Duplicate**, **Remove**, an inline warning when the end time is not after the start time, and a real trainer-overlap hint naming the conflicting class when the chosen trainer is already booked on that weekday/time (inactive courses are excluded from overlap hints). A schedule-check callout summarises conflicts. Sessions are explained as generated 14 days ahead; classes may be saved with zero slots, and editing a course that has no weekly slots keeps the schedule empty (a default slot is added only when creating a new course) until you add a time. Invalid-field focus jumps to the failing control, including the location and discipline selectors. Cancel returns to the classes list or course page, and Save/Cancel stay sticky.

## Classes list

The Classes page supports a **Cards / Table** view toggle (persisted in a
cookie) with URL-backed search, location/trainer filters, sort and pagination.
Both views show discipline, weekly cadence, next upcoming scheduled session,
trial-bookable status, eligible roster count (active/trial students at the
course's location and discipline) and permission-gated quick actions: Open
sessions, Edit and Mark attendance. First-run and filtered-empty states stay
distinct.

## Class detail

The course page header shows location, discipline, trainer, active state and
weekly cadence beside **Edit**, **Add training slot** (opens the edit form at
the weekly times section) and **Delete** (confirmed, `classes:edit`; blocked when
the course has attendance history — deactivate it instead).

- **Upcoming sessions** — each scheduled session shows its eligible roster size,
  marked/trained progress bar and primary **Mark attendance** label (or
  **View attendance** without `attendance:mark`), cancelled sessions show the
  break name (or manual cancellation), and **All sessions** opens Attendance
  filtered to the course.
- **Weekly training times** — each slot shows weekday/time, location,
  trial-bookable status, capacity and an Edit link; a schedule-health callout
  summarises slots, bookable slots, upcoming sessions and cancellations.
- **Side rail** — read-only roster snapshot of active/trial students matching
  the course's location and discipline (links to student profiles, flags when
  no weekly times are set), plus trainer and location contact cards.

## Sessions

Sessions are auto-generated **14 days ahead** from the weekly times by the scheduler (every 5 minutes) and on viewing the schedule or a course page. Generation is idempotent — the same course/date/time is never duplicated.

- **Cancel** a session (e.g. a public holiday) — it's kept with a `CANCELLED` status, never deleted, so history stays honest.
- **Location changes** — past sessions and any session with recorded state keep the location they were generated with, so past attendance never moves.
- **Editing a course** — matching weekly times keep their slot identity, so existing trial-slot links survive; upcoming sessions with attendance, notes, or a cancellation are preserved untouched, while pristine scheduled sessions follow the new slot end time/location (and are cancelled if a calendar break covers the new location on their date, or removed when their weekly time is deleted).

## Calendar breaks

Close a location — or every location — for a date range (holidays, renovations, a long weekend) under **Admin → Calendar breaks** (requires `locations:edit`):

| Field | Notes |
|---|---|
| Name | e.g. "Christmas closure" |
| Location | One site, or **All locations** for a school-wide closure |
| Start / end dates | Inclusive. A single-day closure uses the same date twice. |
| Notes | Optional, staff-only |

Inside a break no new sessions are generated, so the timetable, check-in, member portal and trial booking simply skip those dates. Any session already scheduled in the range is **cancelled** (never deleted) and linked to the break — editing the range moves the cancellations, and deleting the break schedules those sessions again. Manual cancellations are left alone, and past attendance is never rewritten.

The breaks page separates **Upcoming** breaks (with an Upcoming badge) from a collapsible **Past breaks** list. Creating or editing a break shows a read-only **Impact preview** of how many scheduled sessions fall inside the chosen range (and, when editing, how many sessions currently cancelled by this break would be restored because they fall outside the new range or location), plus the break's current cancelled-session count. The preview never mutates anything until you save. A **How breaks work** callout restates that removing or shrinking a break restores only the sessions it auto-cancelled — never manual cancellations. Creating a break does not send any notification email; tell affected families separately (for example with a campaign).

## Timetable

The schedule page shows the selected week's timetable (URL-backed Prev / Today / Next navigator, Monday–Sunday) as responsive weekday cards that become a vertical agenda on narrow screens. Location, trainer and discipline filters sit beside the navigator and are preserved while moving between weeks.

Each slot card shows time, course, location, coach, discipline, trial-bookable status and capacity; inactive classes are marked neutrally, and cancelled sessions stay visible with the break name (or "Cancelled manually") instead of disappearing. Slots that overlap for the same trainer on the same day flag a trainer conflict. Today's column is highlighted with a primary outline and badge.

Empty days show a dashed **Add class here** affordance (requires `classes:edit`) that opens the new-course form pre-filled with that weekday and the active location filter. A week summary shows class count, trial-bookable slots, cancellations and trainer conflicts. Open a course from any slot to see its sessions or take attendance; a **Schedule actions** card links to **New course**, **View courses**, and **Attendance** when permitted.

## Permissions

| Action | Permission |
|---|---|
| View courses & schedule | `classes:view` |
| Create/edit courses, trainers, times | `classes:edit` |
