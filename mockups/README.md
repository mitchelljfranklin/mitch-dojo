# Mitch-Dojo UI review mock-ups

This folder collates the screen review and four new mock-ups built from the
rebuilt live style guide (`/style-guide`, source `app/style-guide/page.tsx`).
It adapts the Mitch-Risk mock-up format (`mockup-bar`, tabs, shared CSS, real
components and copy) to dojo terminology, tokens and flows.

Open `index.html` first: it links all four baseline mock-ups, the collated
screen/child-screen/flow audit, and the round-two improvement review set.

## Round 2 — screen improvement mock-ups (`improvements/`)

Open `improvements/index.html` for the full improvement review hub. It links
**72 screen mock-ups** across six collections, each with improvement callouts
and a review question per screen:

| Collection | File | Screens |
| --- | --- | --- |
| Operations | `improvements/operations.html` | 11 — dashboard, analytics, reports, weekly schedule, classes, class detail, attendance browser/session workspace, belts, discipline tabs, grading event |
| People | `improvements/people.html` | 9 — students list/detail, households, trials board, compliance matrix, incidents list/detail, trainers roster, trainer editor |
| Management — billing, comms & workspace | `improvements/management.html` | 13 — plans, invoices list/detail, campaigns, email log, Admin home, General, Appearance, Locations, Breaks, Users, Roles, user editor |
| Management — programs & platform | `improvements/admin-programs.html` | 14 — membership settings, communications, templates, documents, verification types, learning tree/editor/preview, SMTP, storage, SSO, scheduling, health, audit |
| Member portal, learning portal & public | `improvements/portals.html` | 11 — portal home (desktop + phone), signing, account/preferences, learning home/content/schedule/auth, booking, kiosk check-in, staff auth, profile |
| Create & edit flows | `improvements/flows.html` | 14 — new/edit student, new class schedule builder, grading event, promotion, trial conversion, enrollment, payment, invoice, incident, plan, household, CSV imports, small sheets & global Create menu |

Use the sticky screen list to jump between concepts; “Hide review notes” focuses
on the layouts. The hub includes cross-screen themes and a screen-by-screen
coverage matrix. All pages are static HTML sharing `ui-review.css` plus
`improvements/improvements.css` and `improvements.js` (tabs, notes toggle, TOC
highlight).

## Mock-ups

| # | File | Views | Focus |
| --- | --- | --- | --- |
| 1 | `ui-review-dashboard.html` | Full dashboard · Restricted role | Icon-led header, stat grid, two-column daily workspace, attention queue, quick actions, attendance health |
| 2 | `ui-review-students.html` | Student list · Student detail (two columns) | URL-driven filters, semantic student statuses, PageHeader, two-column profile/attendance/agreements vs membership/belt/household/learning |
| 3 | `ui-review-attendance.html` | Session attendance · Weekly schedule | Roster main column + session summary rail, labelled status controls, 4/2/1 day schedule grid |
| 4 | `ui-review-admin.html` | Appearance & branding · Users & roles | SettingsSection two-column layout, brand preview, three page-width modes, destructive break-glass section |

All mock-ups share `ui-review.css` and use the dojo token families: fixed RAG
for scores/severity, semantic tokens for workflow/feedback, neutral badges for
metadata, Poppins/Geist type roles, icon-led action buttons and logical RTL
spacing.

## Collated recommendations

1. **Two-column workspaces** — detail pages (student, invoice, incident), session
   attendance, appearance settings and dashboard should use a main column plus a
   side rail on wide/large screens, stacking to one column on mobile. Lists and
   charts remain wide/full; form fields stay capped inside cards.
2. **Icon-led action buttons** — every labelled action button carries a leading
   Lucide icon (`aria-hidden="true"`, `size-4`); icon-only buttons have an
   accessible name. Destructive actions keep confirmation dialogs.
3. **Status vocabulary** — student, trial, attendance, enrollment, invoice,
   grading and incident badges follow `DOJO_UI_POLISH_PLAYBOOK.md` §9; incident
   severity and scores use RAG, workflow uses semantic `*-text` tokens and
   metadata/belt ranks stay neutral with labels.
4. **Composites everywhere** — PageHeader (one `h1` per page), SectionCard,
   SettingsSection, FilterBar/FilterField/FilterSearchBar, DataTableShell/
   TableFrame/DataTableColumnHeader, EmptyState, Pagination/ListPager,
   FormField, SubmitButton, ConfirmDialog, InfoCallout, PageSkeleton, RouteError.
5. **Tokens + accessibility** — no raw hex/arbitrary sizes, logical spacing and
   alignment for RTL, visible focus, labelled icon controls, responsive tables
   inside TableFrame/overflow wrappers, accessible charts and progress bars,
   dark-mode parity.
6. **Locked decisions respected** — `/learn` stays Constrained; learning
   markdown renderer and editor directives stay untouched; no `STYLEGUIDE.md`
   (the live page is the source of truth).

## Flows checked

- **Onboarding / trials:** public booking → trials pipeline → convert → student
  create/edit (inline field errors, focus) → enrollment → invoice detail/payment.
- **Programs:** weekly schedule → course detail → session attendance / QR
  check-in → backfill/import → belt ladder, grading event and promotions.
- **Operations:** incident report/detail, compliance agreements + portal signing,
  admin settings (general, appearance, roles/users, scheduling, memberships,
  communication, storage, sign-in/SSO, health) and profile/auth/public surfaces.
- **Learner portal:** `/learn` auth/invite/account and content/schedule stay
  constrained; learning renderer/editor directives untouched by decision.

See `index.html` for the full route-by-route audit table and flow details.
