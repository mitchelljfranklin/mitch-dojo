# Belts & Gradings

Belt progression is per **discipline**, with eligibility computed from cumulative attendance.

## Belts overview

The Belts landing page (`/belts`) is a discipline overview: a stats strip
(disciplines, students ranked, gradings open/closed, students eligible now)
above discipline cards that show the belt colour chain (with named chain text),
active student count, eligible count, next grading date and direct **Ladder**,
**Student progress** and **Gradings** links. The side rail lists upcoming open
grading events with candidates/pending counts and an **Open** link, plus an
**Eligibility snapshot** of students eligible for their next belt and those
within 5 trainings of it. **Add discipline** is the primary header action while
**Import history** and **Export CSV** (downloads all belt history, requires
`belts:view`) stay secondary.

## Disciplines

A school may teach several disciplines (e.g. Karate, Jujitsu). Each discipline owns its **belt ladder** and its students' ranks:

- A student promoted to Yellow (Karate) at one location is Yellow at **every** location teaching Karate.
- A student in two disciplines has separate, independent ranks — Karate attendance never counts toward the Jujitsu ladder.
- Disciplines with courses, learning-page rules, student progression or belt history, or grading history cannot be deleted — remove those dependencies or deactivate the discipline instead.

## Belt ladders

Each discipline's ladder is a ranked list of belts. For each belt you set:

| Field | Meaning |
|---|---|
| Name | e.g. Yellow, Green, Black |
| Colour | Displayed on progression pages and history |
| Required trainings | **Cumulative** total of Present + Late sessions needed to be awarded this belt (0 for the entry rank) |

Required trainings are the cumulative total from the very first class — e.g. Black at 300 means a student training twice a week reaches it around the three-year mark. Ladders are managed on the belts page (`/belts/[disciplineId]`), not in Settings.

::: warning Awarded belts are locked
Belt entries that have been awarded cannot be deleted — history rows keep a copy of the name and colour so old records stay readable even after you reorganise the ladder.
:::

## Eligibility & promotion

The discipline page (`/belts/[disciplineId]`) is organised into URL tabs —
**Progress** (default), **Ladder** and **Gradings** — with counts in each tab
and eligible/active counts in the header. The legacy
`/belts/[disciplineId]/gradings` route redirects to the Gradings tab.

On the Progress tab you see each discipline-assigned student in a table with
sticky student column and sortable-friendly columns for current belt, total
trainings, next belt, eligibility status and actions. A cumulative-rule callout
explains that trainings count across every course of the discipline from the
first class (including starting credit).

The table filters as you type — search by name, filter by **current belt** (or unranked), or show only students **eligible for their next belt** / still **needing trainings** (the grading-day view). Eligible students can be added directly to an **open grading event** from the row actions: the server re-checks eligibility for the student's next belt in that event's discipline, rejects closed events/duplicates, serialises the add against concurrent closing so a candidate can never be added to an event that just closed, and records an audit entry.

Promoting:

1. Open the discipline's progression page.
2. Eligible students show the badge; click **Promote**. The sheet opens with an eligibility context block (current belt, target belt, requirement, recorded trainings, remaining count and an Eligible / Override required badge), a training-history breakdown (attendance sessions, prior credit, total), and a **What happens on save** note describing the new belt row, backfilled lower ranks and reconciled credit.
3. Students below the threshold require the **Override eligibility requirement** tick plus a written **Override reason** - for make-up gradings and exceptional progression. The reason is stored in the promotion audit metadata. The target belt must be **above the student's current belt**: selecting the same or a lower belt is rejected even with an override, and a grading-event promotion whose snapshot target is no longer above the student's current belt shows an inline error instead of recording.

Eligibility counts from the student's very first class, including imported history — see [Importing History](./importing-history).

### Transferring students (starting credit)

If you don't want to import a transferring student's full history, just record their current belt via **Promote**: because it's their **first belt** in the discipline, the sheet shows a **Starting trainings credit** field, prefilled with the belt's requirement - enter more if they had extra sessions, then save. The sheet explains that this prior credit is applied once to the first-belt requirement and then resolved into the permanent counter on promotion. The counter always covers the belt being awarded: a lower value is topped up at save.

### Multi-level gradings

Grading a student past one belt (e.g. Yellow straight to Black) works the same way — the belt picker lists every belt, and the counter is **reconciled at every promotion** so it never sits below the rank just awarded. The next grading therefore always starts aligned with the current rank. If the count is below the target belt's requirement, the promotion needs the **Override** tick; after saving, the counter aligns to the new rank.

Skipped belts are **recorded automatically**: promoting straight to Green (from nothing, or two levels up) also writes the earlier rungs into the student's grading history, marked "Backfilled", so the record always shows a complete ladder view.

## Grading events

A **grading day** for a discipline is scheduled from the discipline's **Gradings** tab:

1. **New grading** — name, date (defaults to today), optional start time and optional location (with an explicit **No location** option). The sheet previews the exact eligible candidates (current → target belt and trainings vs requirement) that will be snapshotted when the event is created, with a snapshot count. If nobody is eligible, creation is disabled with guidance and a link to the **Progression** tab instead of creating an empty event. Every eligible student is added automatically with their next belt as the target.
2. **Event detail** — shows an event summary/details card (discipline, date, time, location, status, created by, created at, notes and outcome counts) beside each candidate's readiness context: current belt, target belt, cumulative trainings vs requirement progress, "Meets/Below requirement" status, any starting trainings credit, and invitation status from the email log.
3. **Email invitations** to the student (falling back to the guardian email) of pending invitees using the grading invitation template. Invitations are deduplicated per candidate: an existing log row (sent or failed) blocks a repeat blast, and failed invitations for still-pending candidates show a **Retry** action that re-sends through the same log row (supported type only). Closed events cannot send invitations, and closed or non-invite log types cannot be retried here.
4. On the day, record each outcome: **Promote** awards the belt on the grading date (reusing the normal promotion rules — counter and history update), **Absent** marks a no-show, **Reset** returns a row to pending. Promotions are recorded once each and lock afterwards. Pending candidates can be selected and marked absent in bulk.
5. **Close grading** is guarded: if any candidate is still pending, closing is refused with an inline message instead of failing; mark them promoted/absent or reset them first.
6. **Print pack** — **Print candidate list** downloads a branded PDF of all candidates; **Certificates (PDF)** downloads a branded certificate page per promoted candidate once at least one promotion exists.

## Permissions

| Action | Permission |
|---|---|
| View belts, ladders, progression, export belt history | `belts:view` |
| Edit ladders, record promotions, import belt history | `belts:edit` |
