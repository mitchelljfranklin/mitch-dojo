# Dojo UI Polish — Implementation Plan

**Companion to:** `DOJO_UI_POLISH_PLAYBOOK.md` (the design contract and review checklist).
**Status:** Draft for review — no code has been changed yet.
**Goal:** move `mitch-dojo` from the default shadcn neutral theme to the polished, token-driven design system used by the reference app, in controlled, confirmable phases.

This plan turns the playbook into an ordered, verifiable sequence. Each phase ends with a **Confirm works** gate: the listed checks must pass and the listed surfaces must be visually confirmed before the next phase starts. Work proceeds one phase at a time; nothing in a later phase begins until the previous phase is confirmed.

---

## Locked decisions (from review sign-off)

1. **Proceed with the playbook's recommendation**: run **Phase 0 (foundations) first**, then page batches one domain at a time.
2. **Typography**: adopt the reference split — **Poppins** as the UI sans (`--font-sans`), **Geist** as `--font-subtext` (labels/metadata/numbers), **Geist Mono** as `--font-mono`. Add the `--font-subtext` token + `@theme` mapping and the `tracking-label` uppercase-label token.
3. **Uppercase labels / subtext numerals**: yes — apply `font-subtext text-xs font-bold uppercase tracking-label` to table headers and labels, `tabular-nums` to numbers.
4. **In-place server table (`use-server-table`)**: **not adopted** in this pass. Lists keep full navigations; do not half-implement it.
5. **Shared markdown**: add a **new** shared `components/markdown-content.tsx` (general, token-styled, `dir="auto"`, `break-words`). Leave `components/learning/markdown-content.tsx` (learning-specific sanitization/directives/video/assets) untouched.
6. **Controlled phased approach** with per-phase confirmation gates (this document).

### Decisions resolved while writing this plan (deviations from the playbook — flagged for review)

- **`/learn` routes stay in the constrained learning shell, not Wide.** The learner portal is a sidebar menu + prose/article surface, not a dense table. The playbook's worksheet marks `/learn` and `/learn/schedule` "Wide min" but `/learn/[slug]` "Constrained"; the resolver matches by exact-or-prefix, so a `/learn` prefix would widen the article and login/account pages too. Resolution: keep the learning content/schedule tree locked constrained (`max-w-6xl`) in its layout and do not list it in `WIDE_ROUTES`; the Member portal shell uses fixed `max-w-5xl` and Your account fixed `max-w-4xl`.
- **No `STYLEGUIDE.md` in dojo.** The live `/style-guide` page is the source of truth; rebuild it in Phase 2 and update this playbook as part of Phase 6. No new `STYLEGUIDE.md` will be introduced unless requested.
- **`lib/tokens.ts` is not a theme file** (it holds auth-token crypto). The theme helper is `lib/theme-tokens.tsx`; all token work targets `app/globals.css` + `lib/theme-tokens.tsx`.
- **Reference score-helper names do not exist in dojo.** `lib/utils.ts` only has `ragTextClass`. Port `ragTintClass`, `ragProgressClass`, `ragIndicatorClass` and `ScoreThresholds` in Phase 0 rather than importing them.
- **Dojo has three incident severities** (MINOR/MODERATE/SERIOUS → RAG green/amber/red). `--rag-blue` is kept for reference parity but has no current dojo consumer.

---

## Phase 0 — Foundations (gate for everything else)

Doing page work before this means doing it twice.

### 0.1 Tokens — `app/globals.css`

Add the semantic, contrast-text, RAG, toast and layout tokens on top of the existing neutral base; do **not** replace the neutral palette wholesale. Keep `--highlight`, `--highlight-foreground`, `--app-header-height`, the `--chart-1..5` palette, and the logo keys.

- Add in `:root`: `--primary-text`, `--success-text`, `--warning-text`, `--destructive-text`, `--info`, `--info-text`, `--rag-blue`, `--rag-green-text`, `--rag-amber-text`, `--rag-blue-text`, `--rag-red-text`, `--toast-success-*`, `--toast-error-*`, `--label-tracking: 0.07em`, and `--radius-header: 1.125rem`.
- Add the `.dark` overrides for the same tokens.
- Add `:root[dir="rtl"] { --label-tracking: 0; }`.
- Fix the pre-existing gap: add `--destructive-foreground` in `:root` and `.dark`, and its `--color-destructive-foreground` mapping.
- Add the `--font-subtext` mapping and the matching `--color-*` entries in `@theme inline` (`--color-primary-text`, `--color-success-text`, `--color-warning-text`, `--color-info`, `--color-info-text`, `--color-destructive-text`, `--color-rag-green-text`, `--color-rag-amber-text`, `--color-rag-blue-text`, `--color-rag-red-text`, `--color-rag-unscored`, `--radius-header`, `--tracking-label`, `--font-subtext`).
- Add the base anchor focus ring and `#main-content:target { scroll-margin-top: 1rem; }` (keep the existing thin token scrollbars).

**Confirm works:** `npm run build` succeeds; a scratch render shows `text-primary-text`, `text-success-text`, `tracking-label` and `bg-success/10 text-success-text` resolve in light and dark; existing RAG/`--highlight`/learning surfaces still render.

### 0.2 Typography — `app/layout.tsx` + tokens

- Add **Poppins** via `next/font/google` and repoint `--font-sans` to it; repurpose the existing **Geist** as `--font-subtext`; keep **Geist Mono** as `--font-mono`.
- Update the root `<html>` `className` to include all three font variables; wire `--font-subtext` into `@theme inline`.

**Confirm works:** `font-sans`, `font-subtext`, `font-mono` classes apply; uppercase labels with `tracking-label` render; Arabic resets `--label-tracking` to 0.

### 0.3 Contrast helpers — `lib/theme-tokens.tsx`

- Keep `relativeLuminance`/`foregroundFor`; add `contrastRatio`, `accentForDarkBackground`, `textColorForTint`.
- Emit derived `--primary-text` for light **and** dark; keep primary/secondary scoped to light mode, and lighten a too-dark custom primary in OKLCH (same hue) for dark mode instead of falling back to indigo.
- Add unit tests (mirror the reference coverage: contrast floor, foreground choice, dark accent lightening, tint text colour).

**Confirm works:** `npm run test`; custom primary in light and dark clears AA and produces a readable `--primary-text`.

### 0.4 Page width — `lib/page-width.ts` + `components/page-main.tsx`

- Add `PageWidth = "constrained" | "wide" | "full"` and `WIDTH_CLASSES` (`72rem` / `96rem` / fluid).
- Add `resolvePageWidth(pageWidth, pathname)` with `FULL_WIDTH_ROUTES` (always full) and `WIDE_ROUTES` (minimum wide), exact-or-prefix matching.
- Resolved lists (see Section "Route widths" below) plus unit tests.
- Update `PageMain` to use the resolver; keep `id="main-content"` and `p-6`.

**Confirm works:** unit tests for exact/prefix/mode priority; 390/768/1024/1280/1440 spot-checks; forms on wide/full pages still cap fields inside cards.

### 0.5 Appearance schema/form — add `wide`

- Extend the page-width setting and its schema (`lib/settings/schema.ts`, the appearance settings accessor) to `constrained | wide | full` (radius already 0–16, default 10).
- Add `Wide` to the Appearance selector (`app/(internal)/admin/appearance-form.tsx`).

**Confirm works:** the selector round-trips `constrained`/`wide`/`full`; `PageMain` reacts to the setting and to route minimums.

### 0.6 Shared helpers — `lib/utils.ts`

- Port `ragTintClass`, `ragProgressClass`, `ragIndicatorClass` and `ScoreThresholds` (dojo thresholds: green ≥ 0.85, amber ≥ 0.6), beside the existing `ragTextClass`, with tests.

**Confirm works:** unit tests for thresholds and class output in both themes.

### 0.7 Composites — port the missing ones once

Create (from the reference patterns, not domain-forked): `components/page-header.tsx`, `section-card.tsx`, `settings-section.tsx`, `filter-bar.tsx`, `filter-field.tsx`, `filter-search-bar.tsx`, `data-table-shell.tsx` (`DataTableShell` + `TableFrame`), `data-table-column-header.tsx`, `list-pager.tsx`, `info-callout.tsx`, `route-error.tsx`, `markdown-content.tsx` (shared), `ui/link.tsx`.

### 0.8 Composites — upgrade the older versions

- `progress-bar.tsx` — `tone`, `label`, `role="progressbar"`, aria values, `StackedProgressBar`.
- `page-skeleton.tsx` — presets `Title/Subtitle/Breadcrumbs/Header/Filters/Tabs/Cards/StatCards/Table/Form/FormCard/FieldGrid/Content`, `aria-hidden` wrapper.
- `search-input.tsx` — debounce 250ms, reset page, preserve filters, reflect back/forward.
- `view-toggle.tsx` — cookie-persisted, `aria-pressed`, sr-only labels.
- `action-group.tsx` — wrap desktop, horizontal-scroll mobile.
- `auto-submit-select.tsx` — submit surrounding form, accessible labels.
- `breadcrumbs.tsx` — `nav` label, home link, truncation, `dir="auto"`.
- `copy-link.tsx` — consistent feedback.
- `confirm-dialog.tsx` — rich `ReactNode` description, `formId` + `onConfirm`, controlled `open`/`onOpenChange`, `confirmDisabled`, stop propagation.
- `stat-card.tsx` — token card (24px body), `tone`/`icon`/`note`/`href`, `trendPolarity`, `format`/`suffix`, string values, `tabular-nums`, `-text` tokens for trends, `prefers-reduced-motion`; keep `ScoreStatCard`.
- `pagination.tsx` — `showRange`, `summary`, `variant`, `onPageChange`, clamping; keep footer `Pagination` + toolbar `ListPager`.
- `empty-state.tsx` — icon tile, `action` slot, `compact`; replace reference vendor/assessment/framework icons with dojo icons.
- `ui/form-field.tsx` — render-prop API, help below, inline error `role="alert"`, `aria-describedby`/`aria-invalid`.
- `ui/combobox.tsx` — hidden input, accessible label, ARIA, optional `value`/`required`.
- `ui/sonner.tsx` — inverse success/error surfaces, semantic icon tints, larger card, bottom-right, 5000ms.
- `ui/submit-button.tsx` — `useFormStatus`, single `Loader2`, optional leading icon.
- `ui/dialog.tsx` / `ui/sheet.tsx` — `data-slot`, token classes, close label, logical positioning.
- `app/(internal)/layout.tsx` — `mr-2` → `me-2`; confirm `Toaster` and `ThemeTokens` mounted.
- `hooks/use-error-toast.ts` — surface load/action errors with the shared toast styling.
- `hooks/use-action-sheet.ts` — sheet focus-return and close-on-success helper (used by Phase 4 sheet editors).

**Confirm works:** `npm run precheck`, `npm run test`, `npm run build`; composites render in isolation.

### 0.9 Rebuild `/style-guide`

Rebuild `app/style-guide/page.tsx` on the ported composites/tokens, organised into Foundations / Components / Patterns / Accessibility & RTL / Content & status. English-only showcase (excluded from catalog localization); production surfaces stay localized.

**Confirm works (end of Phase 0):** all of the above plus the Section 13 checklist against the style guide itself; the user confirms the token/composite inventory matches the playbook.

**Gate:** stop here for user confirmation before any production page is restyled.

---

## Phase 1 — Shell + foundations

- Sidebar: active item uses `sidebar-primary`/`sidebar-accent`; icon tile active `bg-primary text-primary-foreground`; icon-only controls `aria-label`; fixed logo max width.
- Top bar: sticky `h-[var(--app-header-height)]`, border-b, `me-2` separator, theme toggle + user menu.
- `PageMain` applies the resolved width; `id="main-content"` present.
- Mobile drawer + reachable trigger; header actions wrap.
- Keep scroll-to-top, command palette, idle timeout, theme toggle, one shared `Toaster`.

**Confirm works:** shell renders in light/dark + RTL at 390/768/1024; no horizontal overflow; theme toggle works on every page.

---

## Phase 2 — Shared composites applied to the shell

- Replace bespoke page headers/cards with `PageHeader`/`SectionCard`/`SettingsSection` on the admin/settings shell only (no production list/detail restyle yet).
- Confirm `TableFrame embedded`/`FilterBar embedded` contract inside settings sections.

**Confirm works:** settings/admin shell uses composites; `precheck`/`test`/`build` green.

---

## Phase 3 — Page batches (one domain at a time)

Order and recipe (from Section 6). Finish and confirm each before the next.

1. **Dashboard** (`/dashboard`, Full) — `PageHeader` → stat grid (`StatCard`/`ScoreStatCard`) → insight `SectionCard`s → capped recent lists.
2. **Students** — `/students` list, `/students/new`, `/students/[studentId]`, edit, households, import (list/detail/create recipes).
3. **Classes** — `/classes`, new/edit, detail, `/classes/schedule`, `/sessions/[sessionId]`.
4. **Attendance** — roster/list + import.
5. **Belts** — list, detail, gradings list/detail, import.
6. **Memberships** — list, import, invoices list/detail.
7. **Trials** — pipeline.
8. **Trainers** — roster + verifications.
9. **Incidents** — list + detail (severity = RAG, status = semantic).
10. **Compliance** — outstanding agreements.
11. **Analytics & Reports** — charts (fixed palette, accessible summaries) + report lists/export.
12. **Admin** — settings sections, users/roles/sign-in, logs, campaigns, learning, health.
13. **Learning portal** - learner shell (locked constrained `max-w-6xl`), menu, article, schedule; keep the editor's inline-colour/directive behaviour intact.
14. **Public & auth** - `/`, `/book`, `/checkin/[token]`, `/portal` (shared learner header, fixed `max-w-5xl`), auth pages.

Per-batch checklist = Section 13 of the playbook. Commit each batch separately (`polish(students): align list and detail with the design system`).

**Confirm works (each batch):** `precheck` + `test` + `build`; Playwright where a list/detail/flow exists; filters/sort/pagination/permissions/empty states preserved; light/dark + RTL + 390–1440 spot-check; user visually confirms before the next batch.

---

## Phase 4 — Forms and overlays

- `FormField` render-prop adoption on forms; help below, inline errors with focus.
- `SubmitButton` pending state; sheet editors with title/description, `form` footer wiring, `useActionSheet` focus return.
- `ConfirmDialog` `formId`/`onConfirm` on all destructive actions.
- URL-preserving filters/page/sort; `AutoSubmitSelect` proxy-submit pattern.

**Confirm works:** every write path has a pending/disabled state, inline errors, and a toast; destructive flows confirm and submit.

---

## Phase 5 — Polish pass

- Responsive 390/768/1024/1280/1440, dark mode, RTL, focus order, empty/loading/error states, motion (`prefers-reduced-motion`), `dir="auto"`, logical spacing.
- Remove old markup/CSS; no dead code, commented-out blocks or TODOs.

---

## Phase 6 — Verification + docs

- Full gate: `npm run precheck`, `npm run test`, `npm run build`; relevant integration + Playwright suites.
- Update `/style-guide` and this playbook/plan; update affected `docs/` pages and `AGENTS.md`/`ARCHITECTURE.md` if conventions changed.
- Final Section 13 checklist pass over every touched route; confirm no fourth width mode, no raw colours, no second component/icon/table/toast library.

---

## Route widths (resolved for the dojo)

`FULL_WIDTH_ROUTES`: `/dashboard`, `/analytics`.

`WIDE_ROUTES` (minimum wide; prefix widens descendants — treated as intended for these dense list/detail parents):

- `/students` (incl. new/edit/detail/households/import)
- `/classes` (incl. schedule, detail, sessions)
- `/attendance`
- `/belts`
- `/memberships` (incl. invoices/import)
- `/trials`
- `/trainers`
- `/incidents`
- `/compliance`
- `/reports`
- `/admin/users`, `/admin/roles`, `/admin/sign-in`
- `/admin/email-log`, `/admin/audit`
- `/admin/campaigns`

Everything else (forms/settings/prose/auth) stays **Constrained** and uses the global setting. The dedicated learner/member shells are independent of the staff setting: Learning content/schedule is locked constrained (`max-w-6xl`), Member portal caps at `max-w-5xl`, and Your account caps at `max-w-4xl`.

---

## Non-goals (do not do)

- No fourth width mode; no per-page `max-w-*` wrappers.
- No second component library, icon set, table library, or toast library.
- No copying Mitch‑Risk domain components (vendors/assessments/risk register) — copy the patterns only.
- No RAG/status/belt colours as branding controls; no semantic colours for severity/scores.
- No restyle that drops sorting/filters/pagination/permissions/empty states/row links.
- No `revalidatePath` in state-fed `useActionState` actions on the current route (Node ≥ 23 aborts the response).
- No screenshots as the deliverable — the code, the live style guide, and the Section 13 checklist are.

---

## Status (execution record)

Branch `divine`, all phases executed in order with a peer review after each; every
phase re-ran `typecheck`, `lint`, `format:check`, `test` and `build` before commit.

| Phase | Status | Commit(s) | Notes |
| --- | --- | --- | --- |
| 0 — Foundations | Done | `b053c35` | Tokens, Poppins/Geist/Geist Mono, contrast helpers, page-width resolver + tests, RAG helpers, 13 new composites, upgraded stat/empty/pagination/progress/skeleton/confirm/combobox/sonner/submit, rebuilt `/style-guide`. |
| 1 — Shell | Done | `52f9d2f` | Sidebar active/inactive icon tiles; existing shell already met the top-bar/`me-2`/width/toaster contract. |
| 2 — Admin/settings shell | Done | `8b733e8`, `f5fe5cb` | `PageHeader` + `SettingsSection` across all admin pages; `Card` kept only for tables/lists/warnings/learning tree. |
| 3 — Page batches | Done | `b1b6660` (dashboard), `2a9b882` (students), `6be36f1` (classes + session), `16d05ce` (attendance), `50ec337` (belts), `26ac58b` (memberships), `191a20d` (trials), `9c6cb78` (trainers), `d382b68` (incidents, RAG severity), `544fffc` (compliance), `84e80f8` (analytics + reports), `e6f724b` (admin deeper + error boundaries), `530f00d` (learning portal), `3993531` (public + auth + portal) | List/detail/create/settings recipes applied per domain; learning editor sub-pages and renderer untouched; `incidentSeverityTintClass` added with tests. |
| 4 — Forms and overlays | Done | `d5cdf8d` | `useActionSheet` hook (trigger focus return) adopted in every sheet dialog; ~165 Input/Textarea fields moved to `FormField`; `SubmitButton` on pause/record-signature. Remaining Select/Checkbox fields keep `Label` + control (functional; incremental follow-up). |
| 5 — Polish pass | Done | `075a7ca` | Logical spacing/alignment/border/radius utilities, `dir=auto` breadcrumbs, URL-reflecting `SearchInput`, generic internal `loading.tsx`, profile loading skeleton, dead-code cleanup. |
| 6 — Verification + docs | Done | this change | `AGENTS.md` design-system conventions, `docs/configuration/appearance.md` wide width, this status record; full gates re-run below. |

### Locked deviations / notes

- `/learn` content/schedule stays locked **Constrained** (`max-w-6xl`); Your account uses fixed `max-w-4xl` and the Member portal fixed `max-w-5xl`, all in the shared learner shell. The learning markdown renderer and editor
  directives were not restyled (renderer untouched by decision).
- The dashboard stat grid was added in the follow-up resolution below (Phase 3
  originally deferred it because the metric keys did not exist yet).
- Per-page `max-w-3xl` wrappers on form pages were removed in the follow-up; form
  fields are capped inside their cards instead.
- `useActionSheet` deliberately does **not** auto-close on success: sheets keep
  the existing stay-open + Done pattern that the Playwright specs rely on.
- `FormField` adoption covers Input/Textarea/Select fields; native selects that
  need e2e `selectOption` compatibility stay wrapped with visible labels.

### Full peer review (post-Phase 6)

Split across three review agents (design-system compliance, functional
regressions, RTL/i18n/docs). Findings resolved in the follow-up commit:

- Fixed two `FormField` label stringification bugs (booking form, profile
  new-password label) and allowed `FormField` labels/help text to be nodes.
- Converted base semantic text colours (`text-success`/`warning`/`destructive`/
  `info`/`primary`) to the AA-safe `*-text` tokens across app/components.
- `RouteError` now applies `role`/`aria-live`, `fullHeight`, and renders the
  error digest; `DataTableColumnHeader` puts `aria-sort` on the `TableHead`;
  `ScoreStatCard` uses `ScoreThresholds`/`ragTextClass`; StatCard handles
  string values and `trend="stable"`; `incidentSeverityTintClass` reuses
  `ragTintClass`.
- Removed hardcoded English defaults from shared components (`ListPager`,
  `FilterSearchBar`, `SearchInput`, `Combobox`) and gave the mobile learning
  sheet a description; logical-positioned remaining RTL offsets and mirrored
  directional icons.
- Profile page uses `PageHeader` + `SectionCard`; document cards, the learning
  health panel and the preview warning use shared composites; replaced
  arbitrary pixel font sizes and the appearance dark-preview hex with tokens/
  palette classes.
- Hardened `SearchInput` URL sync against stale debounced navigations and
  `FormField` against overwriting ids when `htmlFor` is omitted.
- Updated docs: font stack and RTL notes in `adding-a-language.md`, page-width
  wording in `appearance.md` + all 12 catalogs, and AGENTS.md typography/width.
- Expanded `/style-guide` per playbook 0.4 (foundations, typography, width,
  forms, links/markdown, patterns, breadcrumbs, RTL sample, RAG rules).

Known follow-ups (not defects): `ListPager`/`FilterSearchBar`/
`DataTableColumnHeader`/`StackedProgressBar`/`ScoreStatCard` are available
shared composites not yet wired into a production list; the learning markdown
renderer keeps its pre-existing video title and callout palette by decision;
Playwright e2e requires a `*test*` database URL and was not run against the
dev database.

### Follow-up resolution (open review items + e2e)

- **Composites wired in production:** `FilterSearchBar` + `ListPager`
  (via `components/url-list-pager.tsx`) in the Students and Classes filter
  bars; `DataTableColumnHeader` for sortable Student/Joined headers in the
  Students table (URL `sort` stays in sync with the sort select);
  `StackedProgressBar` (attendance rate distribution) and `ScoreStatCard`
  (average attendance) on Reports.
- **Per-page max-w wrappers removed** from the form pages (students new/edit/
  import, classes new/edit, attendance/belt import, profile); the form fields
  are now capped inside the card instead.
- **FormField Select adoption completed** for all 25 `Label` + `Select` blocks
  using the render-prop API (control props go on `SelectTrigger`);
  `FormField.label`/`helpText` accept nodes (fixes the trainer linked-account
  label).
- **Field-level inline errors + first-invalid focus** added to the Student and
  Course forms: actions return `fieldErrors` alongside the summary error, the
  form renders per-field errors via `FormField` and focuses the first flagged
  control.
- **Dashboard stat grid added:** active students, open trials, classes today,
  overdue invoices (permission-gated) and a `ScoreStatCard` attendance rate,
  backed by existing db helpers; translation keys added to all 12 catalogs.
- **Toast/modal overlap fixed:** the Sonner toaster sits below the modal layer
  (`zIndex: 40`) so bottom-right toasts never intercept sheet footer actions.
- **Playwright e2e** ran against a dedicated `mitch_dojo_test` database:
  **59 passed, 0 failed** (chromium + sso-serial). Test-isolation fixes:
  history-import belt CSV targets the no-discipline kid; compliance/sso specs
  updated for SectionCard/`data-slot` and heading level; rbac-viewer sidebar
  link matched exactly. The suite expects a fresh test database (repeat runs
  accumulate scratch students, pushing the Students list fixtures off page 1).

### Post-review style-guide parity & screen polish (2026-12-27)

- **Appearance width save bug fixed** (`2d5873d`): `saveAppearanceSettings`
  coerced `wide` back to `constrained`; it now uses shared `parsePageWidth()`
  with tests covering all three modes.
- **Live `/style-guide` rebuilt to parity with the Mitch-Risk reference**
  (`0c979f9`): foundations (colour/text tokens, typography, radius, spacing,
  width modes), icon-led action buttons, semantic dojo status vocabulary
  (students, attendance, trials, incidents), progress/score bars, stacked
  progress, `ScoreBadge`/`ScoreRing`/`ScoreTrendChart` with tests, forms,
  tables, overlays/toasts, callouts, empty states, stat/KPI patterns, filters,
  pagination, breadcrumbs, loading/error states and RTL. Added generic score
  components + `scoreRingDashOffset` tests, custom RAG thresholds and
  `ScoreStatCard` icon/tone support.
- **Five screen/section agents reviewed and polished every domain**, each
  followed by an independent read-only peer review and a completeness/fix pass:
  - Dashboard, Students (list/detail/new/edit/import/households), Analytics,
    Reports.
  - Classes, Schedule, Sessions/Attendance, Attendance import, Belts/Gradings.
  - Memberships/Invoices, Trials, Trainers/Verifications, Incidents, Compliance.
  - Admin settings (general, appearance, locations, users, roles, scheduling,
    memberships, communication, email, templates, campaigns, documents,
    verifications, storage, sign-in/SSO, breaks, health, email log, audit).
  - Public booking, QR check-in, member portal, staff auth, profile, learner
    portal/auth.
  Common fixes: icon-led action buttons across pages/sheets/forms; two-column
  detail/settings workspaces; semantic status tones (`*-text` tokens);
  PageHeader/one `h1`; shared composites; `dir="auto"`/logical spacing;
  route-level `PageLoading`/`RouteError` boundaries; select/form
  `aria-invalid`/error wiring; destructive confirmations (attachments, learner
  invite revoke, trainer verification removal); permission-gated grading action;
  reusable sheet state reset on reopen; pending spinners for transition-backed
  forms; shared pending prop on `SubmitButton`, className on `FormField` and
  `DataTableColumnHeader`, optional `EmptyState.description`, `titleClassName`
  on `SectionCard`, `dir="auto"` on shared headings, and Embedded
  `LearnerAccessCard` for household rows. Added `Common.removeConfirm*` keys in
  all 12 catalogs and tests for the new invoice/incident status helpers.
- **Four mock-ups + collated audit** live in `mockups/` with shared
  `ui-review.css`: `ui-review-dashboard.html`, `ui-review-students.html`,
  `ui-review-attendance.html`, `ui-review-admin.html`, plus `index.html` (hub
  with the route/flow audit) and `README.md`. Mock-up tabs and 390px overflow
  were verified with Playwright.
- **Verification:** `npm run precheck` (typecheck, lint 0 errors / 36
  pre-existing warnings, format:check), `npm run test` (340 passed, 223
  skipped integration/DB suites without a test DB), `npm run build`, and
  `npm run test:e2e` against a freshly migrated/seeded `mitch_dojo_test`
  database: **59 passed, 0 failed**. Two e2e selector/confirmation updates
  (`belts.spec.ts`, `learning-auth.spec.ts`) match the new semantic select
  options and revoke confirmation dialog.
