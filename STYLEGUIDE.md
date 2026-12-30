# Mitch-Dojo Style Guide

**Status:** living developer reference  
**Live showcase:** `/style-guide` (`app/style-guide/page.tsx`)  
**Operational contract:** `AGENTS.md`  
**Design contract:** `DOJO_UI_POLISH_PLAYBOOK.md`  
**Review mock-ups & audit:** `mockups/` (`mockups/index.html`)

This file is the day-to-day styling reference for every screen, new or existing.
It records the rules, token families, composites, layout patterns, interaction
conventions and verification expectations. If you add a token, composite,
pattern or status tone, update this file and `/style-guide` in the same change.

---

## 1. Principles

1. **Tokens, not literals.** Use semantic CSS variables and Tailwind token
   utilities. No raw hex/rgb in components (stored user brand values and
   intentionally fixed-contrast preview surfaces are the only exceptions), no
   arbitrary pixel spacing/radii/font sizes, no one-off colours.
2. **Compose, don't rebuild.** Use `PageHeader`, `SectionCard`,
   `SettingsSection`, `FilterBar`, `DataTableShell`, `EmptyState`, `StatCard`,
   `ScoreStatCard`, `ScoreBadge`, `ScoreRing`, `Modal`/`Sheet`/`ConfirmDialog`,
   `FormField` and the shared shadcn primitives.
3. **Simple and easy to manage.** Prefer fewer, connected screens over extra
   configuration. Every screen should make the next action obvious.
4. **Permissions are part of the design.** Hide actions a role cannot perform;
   never leave them visible but disabled or greyed out. Server-side guards are
   still mandatory.
5. **Workflows, not isolated pages.** Creation, edit, delete, import, export,
   filtering, pagination, back navigation and sheet flows must all be checked
   end-to-end. A polished list is not done if its create/edit screens drift.
6. **Accessible by default.** One `h1` per page, labelled controls, visible
   focus, accessible icon-only actions, semantic status labels, keyboard-safe
   dialogs/sheets, `dir="auto"` on user-authored names.

---

## 2. Foundations

### 2.1 Colour families

Three families, never mixed:

| Family | Use for | Tokens |
| --- | --- | --- |
| **RAG** (fixed data palette) | Scores, compliance bands, incident severity/risk indicators | `--rag-green`, `--rag-amber`, `--rag-blue`, `--rag-red`, `--rag-unscored` and `--rag-*-text` |
| **Semantic** | Workflow status, feedback, actions, feedback tones | `primary`, `success`, `warning`, `info`, `destructive` plus `*-foreground` and `*-text` |
| **Neutral** | Surfaces, borders, metadata badges, belt rank chips | `background`, `foreground`, `card`, `muted`, `secondary`, `border`, `accent`, `outline` |

Rules:
- Tinted labels/badges use `bg-{tone}/10 text-{tone}-text` (or
  `text-[var(--rag-*-text)]` for RAG). Never use base semantic text classes
  (`text-success`, `text-primary`, etc.) for text on tints.
- RAG is data-only: never for navigation, buttons, chrome, workflow status or
  workflow progress. Incident severity is the risk/severity exception.
- Belt rank is a neutral chip with the belt's own colour dot + text label; never
  encode rank quality with success/danger.
- Only primary and secondary are configurable in Appearance. RAG/status tokens
  stay fixed and readable in light and dark modes.
- Every score/progress treatment pairs colour with a number/label and has an
  accessible name.

### 2.2 Typography

| Role | Font | Usage |
| --- | --- | --- |
| UI sans | Poppins (`--font-sans`) | Headings, body, controls |
| Subtext/labels | Geist (`--font-subtext`) | Uppercase labels, table headers, metadata, numbers |
| Mono | Geist Mono (`--font-mono`) | Codes, times, IDs |

Keep the existing size scale. Use
`font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase`
for labels and table headers; use `tabular-nums` for numbers, times, counts and
scores. `--label-tracking` is 0 in RTL.

### 2.3 Radius, spacing and elevation

- Radius comes from Appearance (`--radius`, 0–16px, default 10). Cards use
  `rounded-xl`; page headers use `rounded-header`; avoid bespoke radii.
- Card body padding is `p-6`; compact/flush lists use `flush` or `embedded`
  variants. Section gaps inside groups are `gap-4`; page regions `gap-6`.
- Shadows are subtle (`shadow-sm`); do not invent heavy shadows.
- Use logical utilities: `ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`,
  `text-end`, `border-s/e`, `rtl:rotate-180` for directional icons.

### 2.4 Page width

Three modes only (`lib/page-width.ts`): **Constrained** (72rem), **Wide**
(96rem) and **Full** (fluid). `PageMain` resolves route minimums:
- Full always: `/dashboard`, `/analytics`, and the Admin workspace (`/admin`
  and all descendants, regardless of the Appearance setting)
- Wide minimum: `/students`, `/classes`, `/attendance`, `/belts`,
  `/memberships`, `/trials`, `/trainers`, `/incidents`, `/compliance`,
  `/reports`, selected dense workspace lists
- `/learn` stays Constrained (locked decision). The dedicated learner/member
  shells have fixed widths independent of the staff setting: Learning portal
  `max-w-6xl` (with sidebar), Member portal `max-w-5xl`, Your account
  `max-w-4xl`.

Never add per-page `max-w-*` page wrappers. Cap form fields inside cards instead.
Appearance must round-trip all three modes (`parsePageWidth`).

### 2.5 Focus and motion

- Focus uses `ring-ring` (`focus-visible:ring-2 focus-visible:ring-ring/50` with
  `outline-none`), consistent on shared `Button`, `Link`, inputs, selects,
  checkboxes, row links and table headers.
- Loading uses `PageSkeleton` (decorative, `aria-hidden`); errors use
  `RouteError`; spinners use `Loader2` via `SubmitButton` with pending state.
- Respect `prefers-reduced-motion` (stat count-up already does).

---

## 3. Layout patterns

### 3.1 Two-column workspace (detail/settings/dashboard)

Use a main column plus a side rail on `lg` and above, stacking cleanly at 390px:

```tsx
<div className="grid gap-4 lg:grid-cols-3 lg:items-start">
  <div className="flex flex-col gap-4 lg:col-span-2">…main…</div>
  <aside className="flex flex-col gap-4">…rail…</aside>
</div>
```

When the rail holds compact context (dashboard, admin previews), `lg:grid-cols-3`
with main `col-span-2` is preferred. For wide settings/forms with a preview,
`xl:grid-cols-[minmax(0,1fr)_360px]` works. Side rails appear after main content
in DOM order; avoid `order-*` overrides that reverse reading order. Use
`min-w-0` on grid children to prevent overflow.

### 3.2 Page header

`PageHeader` is the only page `h1`. It carries an icon tile, title, optional
description/meta, and actions. On a detail page, put status badges, location or
discipline metadata and summary facts in `meta`; put icon-led page actions in
`actions`. Actions wrap below the title on narrow screens.

### 3.3 Action buttons

- Every labeled action button carries a leading Lucide icon
  (`aria-hidden="true"`, `size-4`; small buttons may use `size-3.5`). Icon
  vocabulary: `Plus` create, `Pencil` edit, `Save` save, `SlidersHorizontal`
  filter, `Download`/`Upload` export/import, `Trash2` destructive delete,
  `RotateCcw` restore/reset, `ExternalLink` open, `Search` search, `Send` send,
  `CheckCircle2` confirm/check-in, `FileDown` PDF/report.
- Keep a visible text label on page/detail actions. Icon-only buttons are
  allowed for compact row actions with an `aria-label` that includes the row
  context (e.g. `Edit Ava Patel`).
- Destructive actions always confirm via `ConfirmDialog` with a working
  `formId`/`onConfirm`; never mutate hidden inputs when the confirmation opens
  (use `onConfirm`). Cancel must have no side effect.
- Server-action submissions show pending state. `SubmitButton` derives pending
  from `useFormStatus`; for `useActionState` + `ActionForm` paths pass
  `pending={isPending}` explicitly so the spinner shows.

### 3.4 List pages and filters

- URL-driven filters: search/status/location/discipline/sort/page in
  `searchParams`; parse with `lib/query-params.ts`/schema parsers; never pass
  raw values to Prisma. Changing a filter resets page to 1. Clear filters link
  preserves nothing (or keeps sort when appropriate). URL-backed client-side
  list filters (Trainers, Admin Locations, Belt progress) use `useUrlFilters`
  (debounced sync, back/forward, optional normalizer) and shared `SearchInput`
  reuses it; validate URL ids against real options so selects never blank out.
  Small fixed in-memory admin searches may use local state when the list is
  already client-filtered.
- Filter bar uses `FilterBar`/`FilterField` with visible labels; `AutoSubmitSelect`
  for auto-submit selects; `FilterSearchBar` for search + filter button.
- Tables live in `DataTableShell` + `TableFrame embedded`/`Table`, with
  `DataTableColumnHeader` for sorted columns, responsive header/body hidden
  classes aligned, numeric cells right/end aligned with `tabular-nums`, and
  long names `min-w-0`/truncate/break-words.
- View toggle (`Rows`/`Cards`) is optional; when offered, persist via
  `ViewToggle` cookie and keep the same filters/sort/actions in both views.
- Empty states distinguish **first run** (`action` to create/import) from
  **filtered zero results** (clear filters action). Never show first-run copy
  when filters are active.
- Pagination uses shared `Pagination`/`ListPager` (URL pager where server-paged)
  and keeps range summary accessible.

### 3.5 Detail pages

- Breadcrumbs on create/edit/detail where hierarchy is non-obvious; `dir="auto"`
  on user-authored names.
- `PageHeader` with metadata/actions; then two-column workspace:
  main = primary record data and history; side rail = compact context
  (membership, belt progress, household, access, profile snapshot).
- History records use bordered divided rows or `TableFrame embedded`; actions
  are icon-led and permission-gated. Long content (`whitespace-pre-wrap`,
  `break-words`) never breaks layout.
- Show score/attendance with `ScoreRing`/`ScoreBadge`/`ProgressBar` plus the
  numeric value; pair any RAG tone with its label.

### 3.6 Create/edit/new screens and sheets

- Use the shared `StudentForm`/`CourseForm` patterns: `FormField` for every
  field with visible label, help text and inline error; `aria-invalid` and
  `role="alert"` errors; focus the first invalid control.
- Group fields in responsive `sm:grid-cols-2` (or 3 for address) sections with
  `border-t pt-4`; cap the form body inside its card (e.g. `max-w-2xl`), not the
  page.
- Footer action row is right-aligned above a border with primary Save/Create
  icon button (+ Cancel when appropriate) and pending state.
- Create flows that navigate end with `redirect(...)` and show a `FlashToast`
  on the destination; stay-on-page saves use `useActionFeedback` (no
  `revalidatePath` in state-fed actions).
- Slide-over editors use the stay-open + **Done** pattern (`useActionSheet`
  for single-trigger sheets and `useSheetTriggerFocus` for manager/list sheets
  with row triggers; both return focus), key the inner state on open so a
  successful save reset happens when reopened, and include `SheetTitle` +
  `SheetDescription` (required).
- Import screens: shared `ImportWizard` with the 3-step **Upload CSV → Check
  preview → Import result** flow above a two-column upload form + column/reference
  guidance side rail (upload first in DOM on mobile). Preview headings say
  **Validation preview** with total/valid/errors/duplicates counts, row numbers
  matching CSV lines, and valid/error/duplicate status badges; extra fields stay
  visible but locked while previewing so preview and commit match. Destructive or
  overwrite notes use `InfoCallout`; **Download template** and cross-links to
  other permitted imports use outline buttons; Back preserves the selected file
  and **Import another file** resets the wizard.
- Never disable/hide existing validation or permission checks for polish.

### 3.7 Dashboard / workspace

- Full width (`PageHeader` + icon-led header actions) → stat grid →
  two-column workspace.
- Main column: today's classes, attention queue (overdue invoices, open
  incidents, failed emails), trial follow-ups.
- Side rail: quick actions (only permitted destinations), attendance health
  (score ring + stacked status breakdown), upcoming grading event, recent
  activity.
- Every widget must read real data through `lib/db/` helpers; no hardcoded
  mock arrays. Hide widgets the role cannot view. Handle empty data gracefully.
- Restricted roles see a coherent subset, never empty boxes or greyed controls.

### 3.8 Session attendance workspace

- Main column: roster card with session scope toggle (`Show everyone`), per
  student status controls with labels and semantic tones (Present success,
  Late warning, Excused muted, Absent destructive), Save attendance action and
  live counted summary.
- Side rail: session details (course/location/time/status), attendance health
  (session check-in rate ring/bar), and any permitted session action. Avoid
  inventing features not in the data model.
- Weekly schedule: responsive 2/4-column weekday cards, time/course/location/
  coach metadata, neutral inactive state, action card with real actions only.

### 3.9 Admin settings and managers

- `PageHeader` + `SettingsSection` groups. Two-column main + preview rail for
  Appearance with live brand preview, three width cards, color/radius/logo
  controls, email logo variant, booking copy, and Save/Reset header actions.
  Reset must confirm and persist defaults.
- Forms use responsive field grids + `FormField`; footers right-aligned with
  icon-led Save/Test/Reset.
- Users/Roles/Audit share a section tab bar with counts; managers use embedded
  filter bars, responsive tables/lists with row context `aria-label`s, and
  destructive confirms. Break-glass controls stay in the Sign-in & SSO security
  area with a destructive/warning `SettingsSection`.
- Preserve field names, hidden inputs, OAuth/SSO config, callbacks, role maps
  and e2e labels when restructuring.

### 3.10 Reports and analytics

- Full width; `PageHeader` with export/print actions. Stat grid (`StatCard` /
  `ScoreStatCard` with icons/notes); charts in `SectionCard`s in a responsive
  two-column grid on xl.
- Charts have accessible labels/summary and readable token-based gridlines for
  light/dark. Tables use `TableFrame`, tabular numbers, sortable headers where
  relevant. Export buttons carry icons and keep CSV UTF-8 BOM/formats intact.
- Creation screens reachable from reports (e.g. new invoice) keep the same
  create-form and sheet standards.

### 3.11 Global navigation (Create menu, command palette, shortcuts)

- `GlobalCreateMenu` in the staff header renders a permission-filtered Create
  dropdown from `lib/create-menu-actions.ts` (New student, New trial, New class,
  Record payment, Log incident, New household), each item icon-led with its
  single-key shortcut shown as a `<kbd>`. It renders nothing when the role has no
  permitted create actions. Household requires `students:view` plus
  `students:create` or `students:edit`; Record payment requires both
  `memberships:view` and `memberships:edit`.
- `KeyboardShortcuts` provides the command palette (`Ctrl/⌘+K` or `?`) using a
  searchable listbox dialog (`aria-label`, `DialogTitle`/`DialogDescription`,
  combobox input with `aria-activedescendant`, option buttons). Create action
  entries use the same permission rules as the Create menu, alongside
  permission-filtered pages and admin sections; typing filters, ↑/↓ moves, Enter opens, Esc closes, Tab moves focus
  to the list, and empty results show a clear no-results line.
- Single-key shortcuts **S / C / P / I** and `?` go through
  `lib/keyboard-shortcuts.ts` (`isShortcutBlocked`, `isEditableEventTarget`,
  `isRichTextTarget`, `hasOpenModal`): never fire while typing in
  inputs/textareas/selects/contenteditable/role=textbox/combobox/searchbox,
  while a dialog or alertdialog is open, or for modified, shifted, repeated or
  composing key presses. `Ctrl/⌘+K` toggles from ordinary inputs but not from
  the rich-text editor or an open modal.

### 3.12 Public, auth, portal and learner surfaces

- Public pages (`/book`, `/checkin/[token]`) use the branded shell, centered
  cards/sections, clear focus and mobile layouts. `/book` uses a two-column
  intro/form layout on desktop.
- Staff auth shell centered card with org branding; one `h1` per page; icons on
  submit buttons; SSO buttons maintain divider/outline pattern; break-glass
  remains local-only and one-time.
- Learner auth cards use `LearnAuthCard` (centered, one `h1`), `/learn` stays
  Constrained, learning content/schedule pages keep the shared layout; the
  learning markdown renderer and editor directives stay untouched.
- `LearnerHeader` is shared by Learning portal (`/learn`), Member portal
  (`/portal`) and Your account (`/learn/account`): brand, language switcher,
  Learning portal / Member portal / Your account links (active surface marked
  with `aria-current="page"` and secondary styling) and Sign out when signed
  in. The Learning portal link is hidden while learning content is disabled in
  General; the standalone `/portal/sign-in` page uses the `LearnerAuthCard`
  shell for member portal email/password, SSO and magic-link sign-in. Portal
  keeps the account link for member accounts; token-only portal links keep
  Sign out but not the account link. Learning content is `max-w-6xl`
  constrained, Member portal `max-w-5xl`, Your account `max-w-4xl`.
- Member portal: shared learner header, `PageHeader` with
  status/locations/member since, six server-rendered URL-backed tabs
  (`?tab=overview|classes|progress|billing|documents|details`, default
  Overview) with count/attention badges and legacy hash redirects, child
  selection preserved across tabs, two-column overview cards, semantic status
  tones, and icon-led download/sign/contact actions in the tab sections.

---

## 4. Component rules

### PageHeader
Icon + `h1` + description + `meta` + wrapping `actions`. Only one per page.

### SectionCard / SettingsSection
`SectionCard` for grouped content with a standard header; `SettingsSection` for
admin groups with a tinted icon head band. Do not nest `SectionCard` inside a
card; use an inner bordered panel or embedded table/filter in that case.
`titleClassName` lets check-in kiosk enlarge its roster heading.

### Data display
- `StatCard`: label, value, note, tone, icon, optional trend/sparkline/href.
- `ScoreStatCard`: score value with RAG text tone (`ScoreThresholds` or custom),
  optional icon/tone/note; keep `tabular-nums`.
- `ScoreBadge`/`ScoreRing`: tinted/threshold RAG score display with accessible
  label; `ScoreRing` uses `scoreRingDashOffset`.
- `ProgressBar`/`StackedProgressBar`: semantic tones for workflow, RAG tones for
  scores; always labelled and paired with text values.
- `EmptyState`: icon, title, optional description (omitted when empty string),
  optional action, `compact` in cards/lists.
- `StatusBadge` samples in `/style-guide` map Prisma enums; do not invent a
  second vocabulary. `Students` statuses: TRIAL info, ACTIVE success, INACTIVE
  muted, ALUMNI neutral. Attendance/session/grading/invoice/incident rules are
  in §5.

### Forms
- `FormField`: label + control (or render-prop control props for `Select`/
  `Combobox`), optional help/error; cloneElement wires `id`, `aria-describedby`,
  `aria-invalid`. Accepts `className`.
- Native `<select>` is allowed where `e2e` `selectOption` or sentinel empty
  values require it, but wrap in `FormField` and use the shared input classes.
- `Checkbox`/`RadioGroup` keep labelled wrappers. Inputs use token focus ring.
- `Combobox`: searchable picker (`components/ui/combobox.tsx`) — a hidden input
  carrying the selected id, an outline trigger button with `role="combobox"`,
  and a filtered `Command` list inside a Popover. Use it when a picker has too
  many options for a native select (student/plan/incident pickers); pass
  `placeholder`, `emptyText`, and `FormField` render-prop aria props.
- `PaymentMethodField`: accessible segmented radio group for payment method
  (Cash, Bank transfer, Terminal, Other), using a `fieldset`/`legend` with
  `sr-only` native radios styled by `peer-checked`/`peer-focus-visible` tile
  labels. Used by single and bulk payment sheets; pair with a required
  reference field for bank transfers.
- `RecipientListField`: `FormField`-wrapped comma-separated email input that
  parses recipients into chips (neutral badges for valid, destructive tint for
  invalid) and surfaces an inline validation error listing invalid addresses.
  Used for staff booking-alert and verification-fallback recipients.
- `SubmitButton`: icon + label + spinner when pending; pass `pending={isPending}`
  for `useActionState`/`ActionForm` flows.
- `ConfirmDialog`: rich description, `confirmLabel`, `formId`/`onConfirm`,
  controlled or triggered; `AlertDialogAction` submits the form. Never mutate
  form state on trigger; use `onConfirm`.

### Import wizard
`ImportWizard` (`components/import-wizard.tsx`) owns the shared 3-step CSV
import flow for students, attendance, belt history, and enrollments: an ordered
step indicator (`aria-label`), upload file field with drop-zone hint plus
**Download template**, **Validation preview** counts and row table, then
**Import result** counts and first errors. Pass `previewAction`, `commitAction`,
the `sampleCsv` from `IMPORT_TEMPLATES`, `otherImports` links, and optional
`extraFields`. It handles pending states, client-side "choose a file first"
validation, Back before commit, and Import another file reset; server actions
stay the authority and re-validate on commit.

### Sheets, toasts, feedback
- Sheets: `SheetTitle` + `SheetDescription`, footer `px-0` inside padded form,
  stay-open + Done after save, focus return via `useActionSheet`/`useSheetTriggerFocus`,
  key inner form/state on open so subsequent entries start fresh. Keep a
  fallback option for an existing linked record while picker data loads/errors
  and disable submit while loading so saves cannot silently clear the link.
- Toaster: Sonner mounted in internal layout, `zIndex: 40` below modal layer,
  semantic icons/contrast surfaces. Success/error toasts via `useActionFeedback`.
- `FlashToast` only for post-redirect feedback.
- `InfoCallout` tones info/warning/neutral for explanation/attention/context.

### Tables
`DataTableShell` wraps header/footer; `TableFrame embedded` inside card bodies;
`Table` primitives only; `DataTableColumnHeader` for sorting (aria-sort on
`TableHead`, optional className for responsive hiding); row links have
focus-visible rings; `dir="auto"` on user-authored cells.

### Icons & logo
Lucide only, `aria-hidden` when decorative, accessible labels for icon-only
buttons. Brand logo renders through `BrandMark`/brand API; never hardcode logo
paths; dark variant optional; emails follow school default language.

---

## 5. Status vocabulary (source: Prisma enums)

| Domain | Stored values | Tone |
| --- | --- | --- |
| Student | TRIAL / ACTIVE / INACTIVE / ALUMNI | info / success / muted / neutral |
| Trial | NEW, CONTACTED / FIRST_CLASS / CONVERTED / LOST | info / accent / success / muted |
| Session | SCHEDULED / CANCELLED | info / muted |
| Attendance | PRESENT / LATE / EXCUSED / ABSENT | success / warning / muted / destructive |
| Enrollment | ACTIVE / PAUSED / ENDED | success / warning / muted |
| Invoice | OPEN / PAID / VOID | info (warning only when OPEN + overdue) / success / muted |
| Grading event | OPEN / CLOSED | info / muted |
| Grading outcome | PENDING / PROMOTED / ABSENT | info / success / warning |
| Incident severity | MINOR / MODERATE / SERIOUS | RAG green / amber / red |
| Incident status | OPEN / CLOSED | warning / muted |
| Campaign | QUEUED / SENDING / SENT / DRAFT | info / warning / success / muted |
| Belt rank | ladder colour | neutral chip + belt dot + text |

Rules: include text labels; derive overdue/at-risk in one place; use `*-text`
tokens for tinted text; keep destructive for genuine destructive/failure states;
metadata stays neutral. Status helpers live in `lib/utils.ts` (RAG/severity/) or
colocated route helpers with tests (`invoice-status.ts`, `incident-tone.ts`).

---

## 6. Content, i18n and RTL

- All user-facing strings are translated through next-intl; `/style-guide` is
  the English-only developer exception. Translator variable is `translate` (or
  `translateX`), never `t`/`d`. Add any new key identically to all 12
  `messages/*.json` catalogs and keep ICU message syntax valid.
- Dates/numbers/currency use `getFormatter`/`useFormatter` with the active
  locale; UTC-midnight calendar dates use `timeZone: "UTC"`.
- `dir="auto"` on user-authored names, emails, titles, notes, markdown; shared
  `PageHeader`/`SectionCard`/`EmptyState` headings are `dir="auto"`.
- Logical spacing/alignment only; no `ml/mr/pl/pr` in new work; mirror
  directional icons in RTL (`rtl:rotate-180`).
- Public/auth/learner layout must work in all supported locales; language
  switcher remains available where required; catalogs stay key-identical.
- Empty states explain the next step with existing copy; do not hardcode
  English fallback copy.

---

## 7. Accessibility & responsiveness checklist

- [ ] One `h1` via `PageHeader` (or branded auth shell); logical heading order.
- [ ] All interactive controls keyboard reachable with visible focus ring.
- [ ] Icon-only buttons have descriptive `aria-label`; icon+label buttons keep
      visible labels; decorative icons `aria-hidden`.
- [ ] Form labels/ids/help/error wired via `FormField`; first invalid field
      focused; errors `role="alert"`.
- [ ] Dialogs/sheets have title + description; destructive confirmations wired
      to submit; focus returns to trigger after sheet close.
- [ ] Tables wrapped in `TableFrame`; header/body responsive classes match;
      `aria-sort` on sorted headers; `aria-current` on active filter links.
- [ ] Charts/progress have accessible names/labels; status never colour-only.
- [ ] No horizontal overflow at 390 / 768 / 1024 / 1280 / 1440; tables scroll
      inside their frame; long names break/truncate without clipping controls.
- [ ] Light and dark modes both read correctly; custom brand colours meet
      contrast; RAG/status semantics unchanged.
- [ ] `dir="auto"` and logical utilities verified for RTL.

---

## 8. Workflow and DoD checklist

A screen or batch is complete only when:

- [ ] Tokens only; colour families respected; base semantic text colours not
      used on tints; no raw hex/arbitrary sizes.
- [ ] Shared composites used; no rebuilt page header/card/table/form controls;
      no nested cards.
- [ ] Action buttons have leading icons; destructive actions confirm; pending
      states show spinner/disabled state; sheets stay open with Done and reset
      state on reopen.
- [ ] Create/edit/new/import/success flows complete end-to-end with validation,
      inline errors, first-invalid focus, redirect/toast behaviour and filter/
      pagination preservation.
- [ ] Permissions hide unavailable controls, server guards intact.
- [ ] List filters/sort/page/view state work via URL/cookie; empty states are
      first-run vs filtered aware.
- [ ] Loading (`PageSkeleton`), error (`RouteError`), fallbacks and route
      boundaries exist for new routes.
- [ ] All new strings exist in all 12 catalogs; ICU/formatting valid; no
      hardcoded UI strings or TODO/FIXME.
- [ ] Tests added/updated (unit/integration/e2e) for new behaviour; e2e
      selectors/accessible names preserved or intentionally updated.
- [ ] `npm run precheck`, `npm run test`, `npm run build` pass; Playwright e2e
      passes against a fresh `*test*` database; Docker image rebuilt after UI
      milestones for end-user validation.
- [ ] Docs (`STYLEGUIDE.md`, `/style-guide`, playbook/plan, affected docs)
      updated in the same change.
- [ ] Old markup/dead code removed; no comments unless requested; code reads
      naturally (descriptive names, no `any`).

---

## 9. Reference mock-ups

`mockups/index.html` is the collated audit hub. The four baseline target screens are:

1. `mockups/ui-review-dashboard.html` — full dashboard + restricted role.
2. `mockups/ui-review-students.html` — student list + two-column student
   detail.
3. `mockups/ui-review-attendance.html` — session attendance workspace + weekly
   schedule.
4. `mockups/ui-review-admin.html` — appearance/branding + users/roles.

Round-two targets live in `mockups/improvements/index.html`, the **72-screen
review hub** across Operations, People, Management, programs/platform, portals,
and create/edit flows (including the shared CSV import wizard and global Create
menu/palette). Treat them as layout/polish targets, not as permission to
hardcode sample data: every widget must read real data and respect permissions
+ i18n.

---

## 10. Known locked decisions

- Learning content/schedule stays locked **Constrained** in its `max-w-6xl` shell; Your account uses the learner shell at `max-w-4xl` and Member portal at `max-w-5xl`, all independent of the staff page-width setting.
- Learning markdown renderer and editor directives stay untouched by UI polish.
- The live `/style-guide` plus this `STYLEGUIDE.md` replace the former absence of
  a style guide; `AGENTS.md` points here first.
- `use-server-table` is not adopted; lists keep full navigations.
- Do not add features not in plan without sign-off (e.g. session notes require a
  deliberate schema decision).
