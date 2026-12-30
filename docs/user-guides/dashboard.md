# Dashboard

The dashboard (`/dashboard`) is the landing page after login - an action-oriented
daily workspace built from real school data. Widgets are permission-filtered, so
each role sees only the cards and actions it can use.

## What's on it

| Widget | What it shows |
|---|---|
| **Stat cards** | Active students (with new-this-month note), open trials (with follow-up count), classes today, overdue invoices (total outstanding balance with invoice count and oldest overdue age) and the 90-day attendance rate |
| **Today's classes** | Today's scheduled sessions with time, course, location, coach, discipline, roster progress (marked of eligible students), break reason when cancelled, status and a shortcut to the attendance sheet |
| **Needs attention** | Overdue invoices, open incident reports and failed-email alerts, each linking to the relevant record or invoice |
| **Trial follow-ups** | Open trial pipeline leads with stage badges, days in trial and a Convert action (or a link to the pipeline stage for New/Contacted leads) |
| **Quick actions** | Permission-gated shortcuts: New student, New trial, New class, Invoices / Record payment, Attendance, Log incident |
| **Attendance health** | Average attendance rate ring for active students over 90 days plus the marked-attendance status split (Present, Late, Excused, Absent) |
| **Upcoming gradings** | The next open grading event with candidate/pending counts, a promotion progress bar and a link to the event |
| **Recent activity** | The latest audit-log entries (requires audit view permission) |

The header **Create** menu and the ⌘K / Ctrl K command palette offer the same
permission-gated create shortcuts from any screen (New student, New trial, New
class, Record payment, Log incident and New household - the household shortcut
requires `students:view` plus `students:create` or `students:edit`, and Record
payment requires `memberships:view` and `memberships:edit`), with single-key shortcuts **S** (student),
**C** (class), **P** (record payment) and **I** (log incident) shown in the
menu. Single-key shortcuts are ignored while
typing in inputs, textareas, selects or the rich-text/contenteditable editor,
while a dialog or sheet is open, and for modified, shifted or repeated key
presses. Small create/edit sheets across Admin, learning pages, verification
types, breaks, households, trials, students/enrollments, memberships and
incident reports share a sticky Cancel/primary footer, keyed reset on reopen,
close/focus-return behaviour and `ConfirmDialog` confirmations for destructive
actions.

For deeper trends - attendance chart, revenue, retention, members per location -
open **Analytics** (see [Analytics](./analytics)). Overdue invoices open from the
needs-attention queue and are ordered for collections follow-up.

Roles without student/class/membership/analytics permissions see a coherent
subset of the dashboard rather than empty or disabled widgets; roles with only
setup access see the getting-started card.
