# Dojo Platform — UI Polish Playbook

**Reference baseline:** Mitch‑Risk v1.9.1 styling system, current as of **2026-12-27** (`STYLEGUIDE.md`, live `/style-guide` and shared components).
**Dojo audit rechecked:** `mitch-dojo` `master` on **2026-12-27**.

**Purpose:** apply the same design language, token contract, component system, page patterns and review discipline used by Mitch‑Risk to the Martial Arts Dojo Platform, which reuses that shell, stylesheet and layout primitives.

**Audience:** an implementation agent (or developer) working through the dojo codebase.

**Stack assumed** — the same as the reference app:

- Next.js App Router + TypeScript. Server Components for reads; Server Actions / Route Handlers for writes.
- Tailwind CSS v4 with CSS-variable design tokens in `app/globals.css`.
- **shadcn/ui** primitives in `components/ui/` (`button`, `card`, `table`, `input`, `label`, `select`, `combobox`, `dialog`, `alert-dialog`, `sheet`, `tabs`, `badge`, `dropdown-menu`, `popover`, `checkbox`, `radio-group`, `skeleton`, `sonner`, …).
- Shared composites in `components/`; `lucide-react` icons; `class-variance-authority` + `cn` for variants.
- TanStack Table only where a list needs sorting/manual pagination; Sonner for toasts.

Do not add a second component library, icon set, table library or toast library. Extend a primitive with `cva` + `cn` instead of forking it; add a missing shadcn component through the project's existing shadcn setup, not by hand-copying a different version.

**Suggested handoff prompt**

> You are polishing the Dojo Platform UI. Read `DOJO_UI_POLISH_PLAYBOOK.md` end to end. Run Phase 0 and produce the route worksheet (Section 14) before editing anything. Then work in batches: implement one page area, self-review against Section 13, run the project checks, and report the batch with the checklist. Do not add a fourth page-width mode, per-page width wrappers, raw colours, a second component library, or domain components copied from another app.

**How to use this document**

1. Read Sections 1–4 completely before touching a page.
2. Run Phase 0 (inventory and foundations). Produce/update the route table in Section 14.
3. Work in batches: one page area at a time, verify, then move on.
4. Do not restyle a page without preserving its data, filters, sorting, permissions and empty states.
5. Use this document as the review checklist at the end of every batch.

---

## 1. Non-negotiables

1. **Tokens, not literals.** No raw hex, arbitrary spacing, one-off radii or font sizes. Use the existing CSS variables and Tailwind token classes.
2. **Compose, don't rebuild.** Use the shared composites (`PageHeader`, `SectionCard`, `SettingsSection`, `FilterBar`/`FilterField`, `DataTableShell`/`TableFrame`, `StatCard`/`ScoreStatCard`, `EmptyState`, `Pagination`/`ListPager`, `ConfirmDialog`, `FormField`, `InfoCallout`, `PageSkeleton`, `RouteError`, …) and the **shadcn primitives in `components/ui/`**. Do not recreate a page header, card, table shell or button locally. If one of those composites is missing, port it once (Section 2, Phase 0) rather than inlining a local copy.
3. **One `h1` per page**, rendered by `PageHeader`.
4. **Branding is limited.** The only tenant-configurable visual values are logo (light/dark in the dojo), primary colour, secondary colour, border radius and the page-width choice. Everything else is fixed design-system territory. RAG colours, status colours and belt colours are **not** branding controls.
5. **Colour has three families with one job each.** RAG is **data-only**; semantic tokens style workflow/status/feedback/actions; neutral `secondary`/`outline` badges are metadata. Never borrow a colour from another family.
6. **Status is semantic.** Status is conveyed by label + shape/tone, never by colour alone. Do not borrow the risk/score palette for ordinary workflow status, progress, navigation or chrome.
7. **Preserve function while restyling.** Sorting, filters, pagination, page size, row links, toasts, permissions and empty states must all survive.
8. **Hide what the user cannot do.** Do not leave a disabled control that implies access. Hide it.
9. **Design for translation** if the app is localized: no hardcoded UI strings, logical CSS properties, ICU plurals, formatted dates. Follow the repo's existing translator name (`translate` in mitch-dojo, `translations` in the reference); never `t`.
10. **No dead UI.** Remove the old markup when you replace it; do not leave both patterns in place.
11. **A page is not "polished" until the checklist in Section 13 passes.**

---

## 2. Phase plan (work in this order)

### Phase 0 deliverable — port the foundations first

Rechecked against `mitch-dojo` `master` on **2026-12-27**. The shell, Tailwind, shadcn, i18n and a two-mode page width are already in place. The **polished token set, three-mode width resolver and most shared composites are not**. Doing page work before this port means doing it twice.

#### 0.1 Tokens — `app/globals.css`

The current dojo file is still the default shadcn neutral theme with a few RAG tokens. Add the semantic, contrast, toast and layout tokens, and map them in `@theme inline` (keep the app's existing `--highlight`, `--app-header-height`, chart palette and logos):

```css
:root {
  --radius: 0.625rem;
  --primary-text: #4338ca;
  --success-text: #166534;
  --warning-text: #92400e;
  --destructive-text: #b91c1c;
  --info: #2563eb;
  --info-text: #1d4ed8;
  --rag-green: #16a34a;
  --rag-amber: #d97706;
  --rag-blue: #2563eb;
  --rag-red: #dc2626;
  --rag-unscored: #9ca3af;
  --rag-green-text: #166534;
  --rag-amber-text: #b45309;
  --rag-blue-text: #1d4ed8;
  --rag-red-text: #b91c1c;
  --toast-success-bg: #18181b;
  --toast-success-fg: #fafafa;
  --toast-success-icon: #4ade80;
  --toast-error-bg: #7f1d1d;
  --toast-error-fg: #fef2f2;
  --toast-error-icon: #fca5a5;
  --label-tracking: 0.07em;
}
:root[dir="rtl"] {
  --label-tracking: 0;
}
.dark {
  --primary-text: #818cf8;
  --success-text: #4ade80;
  --warning-text: #fbbf24;
  --destructive-text: #f87171;
  --info: #60a5fa;
  --info-text: #60a5fa;
  --rag-green: #4ade80;
  --rag-amber: #fbbf24;
  --rag-blue: #60a5fa;
  --rag-red: #f87171;
  --rag-unscored: #6b7280;
  --rag-green-text: #4ade80;
  --rag-amber-text: #fbbf24;
  --rag-blue-text: #60a5fa;
  --rag-red-text: #f87171;
  --toast-success-bg: #27272a;
  --toast-success-fg: #fafafa;
  --toast-success-icon: #4ade80;
  --toast-error-bg: #7f1d1d;
  --toast-error-fg: #fef2f2;
  --toast-error-icon: #fca5a5;
}
```

- Add the matching `--color-*` entries in `@theme inline`: `--color-primary-text`, `--color-success-text`, `--color-warning-text`, `--color-info`, `--color-info-text`, `--color-destructive-text`, `--color-rag-green-text`, `--color-rag-amber-text`, `--color-rag-blue-text`, `--color-rag-red-text`, `--color-rag-unscored`, plus `--radius-header: 1.125rem` and `--tracking-label: var(--label-tracking)`.
- Restore the `font-subtext` mapping (Geist) if the reference typography is used; keep the app's font choices if they intentionally differ.
- Keep `--highlight` and `--highlight-foreground` for the learning content accents; they are not part of the shared semantic/status palette.
- Do **not** replace the app's neutral base palette wholesale; add the semantic layer on top.
- Add the reference base focus rule for anchors (so text links get the ring token) and `#main-content:target { scroll-margin-top: 1rem; }`; keep thin token scrollbars.

Dojo has three incident severity levels; the fixed RAG palette still provides the full green/amber/blue/red scale for risk indicators, scores and coverage freshness. Keep `--rag-blue` available.

#### 0.2 Composites that do not exist yet — create them from the reference implementation

Create these once from the current reference components and their tests:

- `components/page-header.tsx` — icon, title, description, optional meta, wrapping actions; only `h1`.
- `components/section-card.tsx` — optional `title`, `description`, `actions`, custom `header` slot, `flush`, `id`.
- `components/settings-section.tsx` — tinted head band with icon, title/description/actions, `flush`.
- `components/filter-bar.tsx` — filter form shell with wrapping `trailing` slot and `embedded` mode.
- `components/filter-field.tsx` — visible filter label wrapper.
- `components/filter-search-bar.tsx` — standard filter bar with debounced search and trailing slot.
- `components/data-table-shell.tsx` — `DataTableShell` + `TableFrame` (`busy`, `embedded` options).
- `components/data-table-column-header.tsx` — sortable header control with `aria-sort` helper.
- `components/list-pager.tsx` — compact toolbar Previous/Next for in-place lists.
- `components/info-callout.tsx` — info/warning/neutral definition and warning callouts.
- `components/route-error.tsx` — shared route error boundary body with retry.
- `components/markdown-content.tsx` — safe, token-styled markdown block with `dir="auto"`.
- `components/ui/link.tsx` — shared link primitive with focus ring and `default`/`muted`/`unstyled` variants.

Dojo already has `progress-bar`, `page-skeleton`, `search-input`, `view-toggle`, `action-group`, `auto-submit-select`, `breadcrumbs`, `copy-link` and `confirm-dialog`, but they are older versions. Upgrade them rather than creating duplicates:

- `components/progress-bar.tsx` — add `tone`, `label`, `aria-valuemin/max/now` and `role="progressbar"`; add `StackedProgressBar` for segmented progress.
- `components/page-skeleton.tsx` — add the current presets: `Title`, `Subtitle`, `Breadcrumbs`, `Header`, `Filters`, `Tabs`, `Cards`, `StatCards`, `Table`, `Form`, `FormCard`, `FieldGrid`, `Content`; wrapper is `aria-hidden="true"`.
- `components/search-input.tsx` — keep query-preserving URL updates; debounce 250ms, reset page to 1, preserve other filters, and reflect back/forward URL changes.
- `components/view-toggle.tsx` — cookie-persisted rows/cards control with `aria-pressed` and screen-reader labels.
- `components/action-group.tsx` — wrap actions on desktop, horizontally scroll on mobile.
- `components/auto-submit-select.tsx` — submit the surrounding form on change while preserving accessible labels.
- `components/breadcrumbs.tsx` — `nav` label, home link, truncation and `dir="auto"` on user names.
- `components/copy-link.tsx` — consistent copy-to-clipboard feedback.
- `components/confirm-dialog.tsx` — rich `ReactNode` description, `formId`, `onConfirm`, controlled `open`/`onOpenChange`, `confirmDisabled`, and stop dialog click propagation.

#### 0.3 Components that exist but are the older versions — upgrade them

- `components/stat-card.tsx` — replace the `Card` shell with the token card (24px body padding), add `tone`/`icon`/`note`/`href`, `trendPolarity`, `format`/`suffix`, string values, and `tabular-nums`. Use `-text` tokens for trends and icon tiles. Respect `prefers-reduced-motion` in count-up. Keep `ScoreStatCard` for RAG scores with configurable thresholds.
- `components/pagination.tsx` — add `showRange`, `summary`, `variant` and `onPageChange` (for in-place lists); keep shared Pagination for footer and use `ListPager` in the filter bar on long lists.
- `components/empty-state.tsx` — add the icon tile, `action` slot and compact sizing; replace leftover vendor/assessment/framework icons with dojo icons (students, classes, attendance, memberships, invoices, trials, trainers, incidents, reports, sessions, locations, belts, compliance, plus generic users/roles/audit/email/calendar/documents/keys as needed).
- `components/ui/form-field.tsx` — upgrade to the current render-prop API: help text **below** the control, inline error with `role="alert"`, `aria-describedby`/`aria-invalid` wired to the control; support direct child or render-prop children for `Select`/`Combobox` triggers.
- `components/ui/combobox.tsx` — hidden input for form submission, accessible label via `FormField`, `aria-describedby`/`aria-invalid`, optional `value`/`required` and consistent button trigger styling.
- `components/ui/sonner.tsx` — apply the shared high-contrast success/error surfaces, semantic icon tints, larger rounded/shadowed card, bottom-right placement and 5000ms duration.
- `components/ui/submit-button.tsx` — if missing/old, use `useFormStatus`, disable while pending, render one `Loader2` spinner and optional leading `icon`.
- `components/ui/dialog.tsx` / `sheet.tsx` — ensure `data-slot` attributes, token classes, accessible close label and logical positioning classes match the reference.
- `app/(internal)/layout.tsx` — replace physical `mr-2` with `me-2`; confirm the top bar remains `h-14`, sticky and border-b; render the shared `Toaster`.
- `lib/theme-tokens.tsx` — port the current contrast helpers (`relativeLuminance`, `contrastRatio`, `foregroundFor`, `accentForDarkBackground`, `textColorForTint`) so custom primary/secondary/radius settings preserve AA contrast. Current dojo tokens only apply primary/secondary in light mode and do not derive `--primary-text`.
- `components/page-main.tsx` + new `lib/page-width.ts` — see Section 3.4. Dojo currently only has constrained/full; add Wide and route minimums, plus tests for the resolver.
- `app/(internal)/admin/appearance-form.tsx` and settings schema — dojo already exposes logo (light/dark), primary, secondary, **border radius (0–16, default 10)** and a two-option page width; keep those and add **Wide** to the selector/schema (Constrained/Wide/Full); keep dojo-specific booking copy/email logo variant fields.
- `app/style-guide/page.tsx` — rebuild with the real shared composites and tokens; see 0.4.

#### 0.4 Rebuild `/style-guide`

Use the ported composites and primitives so the live page is the reference, organised into these sections:

1. **Foundations** — colour tokens, contrast text tokens, typography, radius (10 default / 16 optional / fixed 18 header), spacing and the 72rem / 96rem / full width frames.
2. **Components** — buttons and icon vocabulary; badges/status; progress, scores and score rings; form controls; links and markdown; tables; overlays and feedback; info callouts; empty states.
3. **Patterns** — stat card grid, `SectionCard`, `SettingsSection`, `FilterBar`, `PageSkeleton`, `RouteError`, `TableFrame`, `Pagination`.
4. **Accessibility & RTL** — focus, labels, contrast, logical spacing and an RTL sample.
5. **Content & status** — status vocabulary, RAG rules/direction table, do/avoid lists.

The showcase is **English-only** and excluded from catalog localization; production surfaces are not. It may frame examples with raw `Card` primitives (the live showcase does), while production pages use the shared composites. Do not generate screenshots for the guide; the user manages site images separately.

#### 0.5 Only then start Phase 1

Buttons, pages and forms created against the default neutral theme will need to be redone.

| Phase | Scope | Deliverable |
| --- | --- | --- |
| 0 | Inventory routes and current patterns; port tokens/width/resolver/composites | Route/recipe table (Section 14); missing composites list; live style guide rebuilt |
| 1 | Shell + foundations | Sidebar, top bar, page-width frame, typography/colour tokens confirmed |
| 2 | Shared composites + style-guide page | `SectionCard`, `PageHeader`, `StatCard`/`ScoreStatCard`, `FilterBar`, `DataTableShell`/`TableFrame`, `EmptyState`, `Pagination`/`ListPager`, status badges, toasts, form fields, loading/error states |
| 3 | Page batches | One area at a time: dashboard, students, classes, attendance, belts, memberships, trials, trainers, incidents, admin |
| 4 | Forms and overlays | `FormField`, submit/pending, sheet editors, confirmations, toasts, URL-preserving filters |
| 5 | Polish pass | Responsive, dark mode, RTL, focus, empty-state copy, motion, loading/error states |
| 6 | Verification + docs | Checks pass; style guide + playbook/STYLEGUIDE updated; no leftovers |

**Batch rule:** finish and verify one area before starting the next. Commit each batch separately with a short message (`polish(members): align list and detail with the design system`).

---

## 3. Foundations

### 3.1 Colour tokens and the colour contract

Use the semantic CSS variables defined in `app/globals.css`:

```
background foreground
card card-foreground
popover popover-foreground
primary primary-foreground primary-text
secondary secondary-foreground
muted muted-foreground
accent accent-foreground
destructive destructive-text
border input ring
success success-foreground success-text
warning warning-foreground warning-text
info info-text
rag-green rag-amber rag-blue rag-red rag-unscored
rag-green-text rag-amber-text rag-blue-text rag-red-text
sidebar sidebar-foreground sidebar-primary sidebar-accent sidebar-border sidebar-ring
toast-success-* toast-error-*
```

**Three families, one job each:**

1. **RAG data** — scores, compliance bands, severity accents/badges, risk indicators/bars, coverage freshness. Fixed tokens; never branding; never workflow status/progress/buttons/navigation/generic feedback.
2. **Semantic workflow/feedback** — `primary`, `success`, `warning`, `info`, `muted`, `destructive` for workflow statuses, progress bars, review state, feedback/toasts, destructive actions and navigation/chrome.
3. **Neutral metadata** — `secondary` / `outline` badges for question types, Required, tags, codes, template versions, role types, comment visibility. No semantic or RAG tint for decoration.

Rules:

- Tinted labels use **`*-text`** tokens for the text: `text-success-text`, `text-warning-text`, `text-info-text`, `text-destructive-text`, `text-primary-text`, `text-[var(--rag-green-text)]`, etc. The base `success`/`warning`/`info`/`rag-*` values are for fills, bars and accents.
- Example badge: `bg-success/10 text-success-text`, not `text-success`; RAG example `bg-[var(--rag-green)]/10 text-[var(--rag-green-text)]`.
- Do **not** use `text-primary` for text on a primary tint or as a link colour; use `text-primary-text`. Do not use base RAG tokens for text on a tint.
- The admin-chosen primary replaces primary buttons, focus rings, the active sidebar icon/ring, and primary-tinted labels/links through a derived `--primary-text` that clears AA on the worst-case light/dark surface. The default indigo tokens are hand-tuned for AA.
- In dark mode, a custom primary that is too dark must be lightened in OKLCH (same hue) until it clears the contrast floor; do not fall back to indigo. Reuse `lib/theme-tokens.tsx`; do not invent a new contrast helper.
- **RAG palette is fixed, not configurable.** Only Primary and Secondary are configurable in Appearance. Existing stored RAG values are ignored by the reference schema/form.
- Dark mode is a first-class theme. Every colour decision must be checked in both themes.

#### Fixed RAG mapping

| Context | Direction | Mapping |
| --- | --- | --- |
| Risk indicators, severity accents, risk bars | higher is worse | Critical red · High orange · Medium blue · Low green |
| Risk-level badges | higher is worse | Critical red · High orange · Medium blue · Low neutral |
| Score / compliance | higher is better | High green · Medium amber · Low red |
| Coverage freshness | higher is better | Assessed in window green · Stale amber · Never assessed red |
| Unscored | none | Grey |
| Workflow status, review progress, feedback | semantic, not RAG | Explicit matrix in Section 9 and `STYLEGUIDE.md` §10 |

- Blue is the Medium risk level, not a score band. Risk-level badges use Low neutral; the Low bar/accent stays green.
- Scores and progress must always show a readable number or label next to the colour. Pair score colour with percentage in `ScoreBadge`/`ScoreRing`/`ScoreStatCard`; workflow progress pairs a bar with `%` and uses semantic status tones.
- Reuse the shared score helpers in `lib/utils.ts` (`ragTextClass`, `ragTintClass`, `ragProgressClass`, `ragIndicatorClass`, `ScoreThresholds`) rather than re-deriving thresholds in every component.
- If the app generates PDFs, map CSS tokens through a shared PDF theme helper; scores/compliance/severity/risk/coverage use fixed RAG, workflow/feedback use semantic tokens. Register locale fonts and document direction for RTL.

### 3.2 Typography

| Role | Family | Classes |
| --- | --- | --- |
| UI text | sans (Poppins or configured sans) | default `font-sans` |
| Subtext, labels, metadata, numbers | subtext (Geist) | `font-subtext` |
| Code / identifiers | mono (Geist Mono / configured mono) | `font-mono` |

- Page title: `text-2xl font-semibold tracking-tight` (inside `PageHeader`).
- Major region headings on long-form/showcase pages: `text-xl font-semibold`.
- Section/card title: `text-base font-semibold`.
- Uppercase labels: `font-subtext text-xs font-bold uppercase tracking-label`.
- Numbers in tables/stat cards: `tabular-nums`.
- Status labels use sentence case: "Active member", "Awaiting payment", "Under review".
- Do not shrink body text to force a layout. Wrap or truncate instead.
- Arabic/RTL: `--label-tracking` becomes `0` via `:root[dir="rtl"]`.

### 3.3 Spacing, radius and elevation

- Card body padding: **24px** (`p-6`); header band `px-6 py-4`.
- Page regions: `flex flex-col gap-6`; inner groups `gap-3` / `gap-4`.
- `--radius: 0.625rem` (**10px default**). Admins may raise it to **16px** in Appearance; valid range **0–16**. Do not introduce one-off radii.
- Page header uses `rounded-header` (**18px**, fixed) and `bg-muted/70`.
- Cards/sections: `overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm`.
- Shadows stay subtle. No heavy drop shadows.
- Use logical spacing (`ms-*`, `me-*`, `ps-*`, `pe-*`) so RTL mirrors cleanly.

### 3.4 Page width — Constrained, Wide and Full only

The reference has **three** shared width modes. Do not add a fourth mode and do not add per-page `max-w-*` wrappers.

```ts
export type PageWidth = "constrained" | "wide" | "full";

const WIDTH_CLASSES: Record<PageWidth, string> = {
  constrained: "mx-auto w-full max-w-6xl",   // 72rem: forms, settings, prose, auth
  wide: "mx-auto w-full max-w-[96rem]",      // 96rem: dense lists/tables
  full: "",                                   // fluid: dashboard/portfolio dashboards
};
```

`PageMain` applies the class once from the shell:

```tsx
const resolvedWidth = resolvePageWidth(pageWidth, pathname);
<main id="main-content" className={`flex-1 p-6 ${WIDTH_CLASSES[resolvedWidth]}`}>
  {children}
</main>
```

Resolver rules (port `lib/page-width.ts` with its unit tests):

- `FULL_WIDTH_ROUTES` always resolve to `full` regardless of setting (reference: `/dashboard`, `/reports/portfolio`). A dojo adaptation should include at least `/dashboard` and any agreed analytics overview.
- `ADMIN_ROUTES` always resolve to `full` for the Admin workspace (`/admin` and all descendants) regardless of the Appearance page-width setting.
- `WIDE_ROUTES` are **minimum** width: when the global setting is `constrained`, routes matching a wide entry resolve to `wide`.
- Otherwise the global setting (`constrained`, `wide`, or `full`) is used.
- Route matching is exact-or-prefix (`pathname === route || pathname.startsWith(route + "/")`). **Prefix matching means a parent route makes its detail/edit descendants at least wide.** If a dense parent is listed, either accept wide descendants or list exact child routes instead. The reference intentionally lists dense parents such as `/vendors`, `/assessments`, `/templates`, `/risk-register`, admin logs/users/roles and `/trust-center`, so their child routes are also at least wide; forms inside them still cap their field grid with `max-w-2xl`.
- `PageMain` includes `id="main-content"` for the skip link.
- Forms inside a `full` or `wide` page still cap fields with `max-w-2xl`/sensible field grid width inside the card, not a page wrapper.
- Tables must scroll inside `TableFrame`/`overflow-x-auto` in **all** modes. Full/wide never means "allow the document to overflow".
- Verify 390 / 768 / 1024 / 1280 / 1440 with all three modes; ensure the appearance form/default settings round-trip `constrained`, `wide`, `full`.

### 3.5 Branding: primary, secondary, logo, radius, width

Only these are tenant-configurable. Status, RAG, belt colours and layout structure stay fixed.

- **Primary** drives primary buttons, focus rings, links, active sidebar icon/ring and primary-tinted labels/links.
  - Test white/dark foreground contrast; `foregroundFor()` chooses the foreground token rather than ignoring contrast.
  - In dark mode, derive a lightened same-hue accent when the chosen primary is below the luminance floor (`accentForDarkBackground`).
  - Derive `--primary-text` against the worst-case light/dark tinted surfaces (`textColorForTint`) so tinted labels/links clear 4.5:1 AA.
  - Never use primary as a status colour.
- **Secondary** is a surface/background accent. Do not use it for body text. Follow the reference: the custom secondary is applied in light mode and dark mode keeps the tuned dark palette; ensure foreground contrast in both themes.
- **Border radius:** integer **0–16**, default **10**; `ThemeTokens` writes `--radius: calc(borderRadius / 16)rem` (or equivalent) on `:root`.
- **Page width:** `constrained` / `wide` / `full` (Section 3.4).
- **Logo (light and dark):** upload, preview, replace and remove. Removal is destructive → `ConfirmDialog` with `onConfirm`/hidden form input.
  - Dojo stores light and dark logos (`logoKey` / `logoDarkKey`); handle both with per-theme fallback. Keep the logo area fixed-size so the header does not jump.
  - Always provide alt text / accessible name; fall back to the dojo name when no logo exists.
  - Follow the app's storage model. The dojo brand logo is intentionally public for unauthenticated pages (`/book`, `/portal`, `/learn`); student photos and attachments stay behind authenticated routes. Delete the stored file when replaced/removed.
- **Charts** keep the fixed chart palette (`--chart-1..5`). Do not recolour charts with the tenant primary beyond the single accent already in the design. Chart containers need an accessible name and textual description.
- **Status colours, RAG colours and belt colours are never branding controls.**
- In the reference the Appearance form also keeps dojo-specific booking copy/email-logo fields; keep them in the appropriate settings group, not in the shared design-token contract.

---

## 4. Shell

Reuse the existing shell; do not fork it.

- **Sidebar**: grouped navigation with one active item. Active item uses `sidebar-primary`/`sidebar-accent`; icon tile active `bg-primary text-primary-foreground`, inactive `bg-muted text-muted-foreground`; icon-only controls have `aria-label`. Sidebar header may use the subtle `from-primary/10 via-primary/5` gradient; logo max width fixed (e.g. `max-w-[120px] h-8`).
- **Top bar**: sticky, `h-14` (dojo: `h-[var(--app-header-height)]`, 3.5rem), bottom border, contains sidebar trigger, separator (`me-2`), optional admin shortcut, theme toggle and user menu. No page title here.
- **Content**: `PageMain` with the resolved width class and `p-6`; it owns `id="main-content"`. Public pages/style guide also expose `id="main-content"`.
- **Mobile**: sidebar becomes a sheet/drawer; trigger remains visible. Header actions wrap, never overflow.
- **Breadcrumbs** on create/edit/detail pages where the hierarchy is non-obvious (not every top-level list).
- **Scroll-to-top**, **keyboard command palette** and **idle timeout** are shell features; keep them if present and keep their dialog/ARIA behavior consistent.
- **Theme toggle** must work on every page; no page may hardcode light-only colours.
- **Toaster**: one shared `<Toaster />` in the internal layout; bottom-right, 5s, token-styled.

Dojo navigation suggestion (adapt to the app):

```
Operate:   Dashboard · Schedule · Attendance
Members:   Students · Memberships · Payments · Gradings
Catalogue: Classes · Instructors · Locations
Manage:    Settings (Dojo, Branding, Users, Roles)
```

---

## 5. Composite catalogue

These are the components to reuse. Confirm import paths in the dojo repo and do not fork them. Code snippets below use `translations(...)`; in `mitch-dojo` the translator is named `translate`.

| Composite | Use |
| --- | --- |
| `PageHeader` | The page's only `h1`; icon tile, description, meta, actions |
| `SectionCard` | Grouped content with optional title/description/actions/custom header; `flush` for tables |
| `SettingsSection` | Settings groups with the tinted head band and icon |
| `StatCard` / `ScoreStatCard` | Summary value, label, note, icon, tone, trend/sparkline, optional link; `ScoreStatCard` renders RAG score values |
| `FilterBar` / `FilterField` / `FilterSearchBar` | Filters, Apply/Clear, scope controls, trailing controls; debounced URL search |
| `DataTableShell` / `TableFrame` | Table card with flush body/footer; bordered scrollable table frame (`embedded` inside settings) |
| `EmptyState` | First-run and no-filter empty states with icon tile, optional action, compact sizing |
| `Pagination` / `ListPager` | Footer paging + optional toolbar paging; range summary; in-place paging |
| `ConfirmDialog` | Destructive confirmation tied to a form id or `onConfirm` |
| `FormField` / `Combobox` / `SubmitButton` | Accessible labels/help/error wiring, searchable select, pending submit button |
| `InfoCallout` | Definition, explanation, and warning callouts |
| `ProgressBar` / `StackedProgressBar` / `BarBreakdown` | Semantic or RAG progress tracks paired with values; breakdown rows |
| `ScoreBadge` / `ScoreRing` | Tinted RAG score pill and radial gauge (always paired with %) |
| `Toaster` | Centralized Sonner styling and semantic icons |
| `PageSkeleton` / `RouteError` | Loading presets and route error boundary with retry |
| `MarkdownContent` / `Link` / `Breadcrumbs` | Safe markdown, shared links, breadcrumb navigation |

Reference-domain badges (`AssessmentStatusBadge`, `VendorTierBadge`, `FindingBadges`, etc.) are examples of the pattern; build dojo-specific equivalents for dojo statuses (Section 9) rather than importing reference domain names.

### PageHeader

```tsx
<PageHeader
  icon={Users}
  title={translate("title")}
  description={translate("subtitle")}
  meta={<Badge variant="secondary">Active</Badge>}
  actions={
    <>
      <Button variant="outline" size="sm"><Download /> Export</Button>
      <Button asChild><Link href="/students/new"><Plus /> New student</Link></Button>
    </>
  }
/>
```

- Actions sit on the right and wrap below the title on narrow screens.
- Page header is the only `h1`. Cards use `h2`.

### SectionCard

```tsx
<SectionCard
  id="upcoming"
  title={translate("upcoming")}
  description={translate("next30Days")}
  actions={...}
  flush={false}
>
  ...
</SectionCard>
```

- `flush` removes body padding for tables/lists.
- Use `header` for a fully custom header; use `id` for anchor links.
- Do not wrap a `SectionCard` inside a raw `Card`.

### SettingsSection

```tsx
<SettingsSection
  icon={Building2}
  title={translate("dojoDetails")}
  description={...}
  actions={...}
>
  <form className="flex flex-col gap-4">...</form>
</SettingsSection>
```

- One section per concept; body uses `flex flex-col gap-4 p-6`.
- Save buttons live inside the section in a consistent footer row.
- Danger zone sections use `variant="destructive"` actions and a confirmation.
- Inside a settings section, use `TableFrame embedded` / `FilterBar embedded` rather than nesting cards.

### StatCard / ScoreStatCard

```tsx
<StatCard
  label="Active students"
  value={128}
  note="+6 this month"
  icon={<Users aria-hidden="true" className="size-4" />}
  tone="accent"
  trend="up"
  trendPolarity="positive-up"
  sparklineData={[96, 102, 110, 128]}
  href="/students?status=ACTIVE"
/>
<ScoreStatCard label="Average score" score={0.82} tone="accent" note="Latest scored assessment" thresholds={{ green: 0.85, amber: 0.6 }} />
```

- Tones: `neutral` (totals), `accent` (current/primary), `info` (scheduled/upcoming), `warning` (needs attention), `success` (healthy), `danger` (overdue/at risk). Icon tile tones are semantic context, not data bands; score values use RAG through `ScoreStatCard`/`ScoreBadge`/`ScoreRing`.
- `value` may be a number or pre-formatted string; `format` supports number/percent, `suffix` appends a unit; `href` makes the card a focusable link.
- `trendPolarity` decides whether up/down is positive (`positive-up` default, `positive-down` for metrics like overdue payments, `neutral` to stay muted); always use `-text` tokens, never base RAG for trend arrows.
- Respect `prefers-reduced-motion` in count-up; render `—` for missing values; use `tabular-nums`.
- Grid: 1 column mobile, 2 at `sm`, 4 at `xl` (or 3 for a 3-metric page). Never a 5+ column stat row on mobile.

### FilterBar / FilterField / FilterSearchBar

- `FilterField` gives every filter a visible label (`font-subtext text-muted-foreground text-sm font-medium`).
- Apply button: `variant="outline" size="sm"` with `SlidersHorizontal`; Clear is a ghost button shown only when a filter is active.
- Keep filters in the URL. On submit, reset the page to 1. Preserve other params when searching.
- `FilterSearchBar` wraps debounced search (250ms) in the shared filter bar; `SearchInput` reflects URL back/forward and resets `page`.
- Trailing controls (view toggle, scope segmented buttons, `ListPager`) belong in the `trailing` slot, right-aligned and wrap on narrow screens.
- Scope controls use `aria-pressed` segmented buttons, not links.
- `embedded` removes the outer card shell when inside `SettingsSection`.

### DataTableShell / TableFrame / DataTableColumnHeader

```tsx
<DataTableShell title="Students" description={...} footer={<Pagination ... showRange />}>
  <TableFrame busy={isPending}>
    <Table>...</Table>
  </TableFrame>
</DataTableShell>
```

- `DataTableShell` is a flush `SectionCard`; footer gets top border/padding.
- `TableFrame` always owns `overflow-x-auto`; `embedded` omits the border when inside `SettingsSection`; `busy` sets `aria-busy` and dims/block interactions.
- `DataTableColumnHeader` is the sortable header; keep `aria-sort` via `ariaSortForColumn`, and keep URL `sort` in sync with any sort select.
- Do not double-wrap tables in ad-hoc borders when using `DataTableShell`.

### EmptyState

Two distinct states:

- **First run / no records:** friendly icon tile + what to do next, with optional `action` primary button.
- **Filtered empty:** short text ("No students match the selected filters"), filters still visible so the user can clear them.

`icon` is required; use dojo icon keys (`students`, `classes`, `attendance`, `memberships`, `invoices`, `trials`, `trainers`, `incidents`, `reports`, `sessions`, `locations`, `belts`, `compliance`, …). Use `compact` in cards/admin lists. Never show first-run copy when a filter is active.

### Pagination / ListPager

- Footer `Pagination` shows "Showing X–Y of Z" (`showRange`) or custom `summary`; supports `variant="inline"` for toolbar use, clamps out-of-range pages, and supports `onPageChange` for in-place lists (otherwise links preserve the query string).
- On long lists, repeat Previous/Next in the filter bar via `ListPager`; disable both while pending.
- Shared constants: `LIST_PAGE_SIZES = [10, 25, 50, 100]`, `DEFAULT_LIST_PAGE_SIZE = 10`; omit the default from the URL, reset to page 1 when page size changes.
- Use `aria-live="polite"` summary and disabled states at boundaries.

### ConfirmDialog

```tsx
<form id="delete-student" action={deleteAction}>
  <input type="hidden" name="id" value={student.id} />
  <ConfirmDialog
    title={translate("deleteTitle")}
    description={translate("deleteDescription", { name: student.name })}
    confirmLabel={translate("delete")}
    formId="delete-student"
  >
    <Button type="button" variant="destructive" size="sm"><Trash2 /> Delete</Button>
  </ConfirmDialog>
</form>
```

- `formId` is mandatory when confirming a form; without it the confirm button is a no-op.
- Hidden inputs live in the form, not in the dialog body.
- Use `onConfirm` for menu/hidden-input actions (e.g. logo removal sets a hidden input before submitting the existing form), optionally with controlled `open`/`onOpenChange` and `confirmDisabled`.
- Stop propagation on dialog content; row-click editors behind a portal must guard `event.currentTarget.contains(event.target)`.
- Use for delete, archive, cancel membership, revoke access, logo removal, reset defaults.

### Slide-over editor (Sheet)

```tsx
<Sheet open={open} onOpenChange={setOpen}>
  <SheetContent className="w-full overflow-y-auto sm:max-w-md">
    <SheetHeader>
      <SheetTitle>Edit student</SheetTitle>
      <SheetDescription>Update contact details and membership.</SheetDescription>
    </SheetHeader>
    <form id="student-form" className="flex flex-1 flex-col gap-4 px-4">
      ...
      <SheetFooter className="px-0">
        <Button type="submit" form="student-form"><Save /> Save</Button>
        <Button type="button" variant="outline" onClick={close}>Cancel</Button>
      </SheetFooter>
    </form>
  </SheetContent>
</Sheet>
```

- Title **and** description are required.
- Footer actions use `form="the-form-id"`; `SheetFooter` uses `px-4` (or `px-0` inside a `px-4` form).
- Close the sheet when the action state becomes `ok` (via effect), toast the result, and restore focus to the trigger (`useActionSheet` helper).
- Use `sm:max-w-2xl` only for a permission matrix/complex editor.

### FormField / Combobox / SubmitButton

```tsx
<FormField label={translate("email")} htmlFor="email" helpText={...} error={error}>
  {(controlProps) => <Input {...controlProps} type="email" />}
</FormField>

<FormField label={translate("student")} htmlFor="student">
  {(controlProps) => (
    <Combobox {...controlProps} name="studentId" options={options} placeholder={...} emptyText={...} />
  )}
</FormField>
```

- `FormField` passes `{ id, "aria-describedby", "aria-invalid" }` to render-prop children, or clones a direct element; help text renders below the control, error uses `role="alert"`.
- `Combobox` keeps a hidden input for form submission and wires ARIA through `FormField`.
- `SubmitButton` uses `useFormStatus`, disables while pending, shows one `Loader2` spinner and optional leading `icon`.

### Progress, scores and breakdowns

- `ProgressBar` takes `value` (0–100), `tone` (`accent`, `success`, `warning`, `danger`, `muted`, `info`, `rag-green`, `rag-amber`, `rag-blue`, `rag-red`, `rag-unscored`), `label`, `trackClassName`, `className`; sets `role="progressbar"` and aria values. Always pair with a numeric value/label.
- `StackedProgressBar` renders segmented ratio bars with `role="img"` and `aria-label`.
- `BarBreakdown`/`StackedBarBreakdown` render labelled rows with link support and accessible labels; use for insight cards / freshness distributions.
- `ScoreBadge` (`sm`/`default`/`lg`, thresholds) and `ScoreRing` (radial gauge with centred %) pair RAG colour with readable percentage; null renders `—`.
- `VendorRiskTrendChart`/sparklines are examples of compact trend visuals; pass configured thresholds and accessible labels. Chart containers should have meaningful `role="img"`/`aria-label` and avoid hiding single-point data.

### Toasts and feedback hooks

- One shared `<Toaster />`; do not restyle individual toasts.
- Success and error use high-contrast inverse surfaces (`--toast-success-*` / `--toast-error-*`); warning/info use tinted semantic surfaces; icons use semantic/icon tokens and are decorative (`aria-hidden`).
- Larger rounded/shadowed card, bottom-right, 5s duration, `title` semibold and `description` muted; all toasts use the shared styling.
- Success toasts are short and past tense ("Student updated."). Errors explain the next step.
- `useActionFeedback(state, onSuccess?)` shows the action toast and calls `router.refresh()` on success; `useFormToast(state)` toasts message/error changes; `useErrorToast(error, message)` surfaces load errors; `useActionSheet` manages trigger focus return.
- Do not toast on every keystroke or on validation errors that belong inline.

### InfoCallout / MarkdownContent / Link

- `InfoCallout` tones: `info` (default, `border-info/25 bg-info/5`), `warning` (`border-warning/30 bg-warning/10`), `neutral` (`border-border/60 bg-muted/30`); optional title, icon tile. Use for definitions/explanations/attention notes instead of ad-hoc tinted paragraphs.
- `MarkdownContent` safely renders markdown with token-based headings/lists/tables/code/links, `dir="auto"` and `break-words`; do not render untrusted markdown manually.
- `Link` variants: `default` (`text-primary-text hover:underline`), `muted`, `unstyled`; shared focus ring. Link-styled actions use `Button` (`variant="link"` uses `text-primary-text`).

### PageSkeleton / RouteError

- `PageSkeleton` presets: `Title`, `Subtitle`, `Breadcrumbs`, `Header`, `Filters`, `Tabs`, `Cards`, `StatCards`, `Table`, `Form`, `FormCard`, `FieldGrid`, `Content`. Wrapper and `Skeleton` are decorative (`aria-hidden="true"`); do not put meaningful text inside.
- Route `loading.tsx` files compose `PageSkeleton` presets instead of bespoke skeleton layouts.
- `RouteError` props: `title`, `description`, `retryLabel`, `error`, `reset`, optional `fullHeight`, `headingLevel` (1/2), `liveAlert` (default `role="alert"`); retry button uses `RotateCcw`. Localize all copy.

### Breadcrumbs / ViewToggle / ActionGroup / AutoSubmitSelect

- `Breadcrumbs`: `nav` with localized label, home link, `/` separators, truncated segments with `dir="auto"` for user-authored names; preserve list context in links.
- `ViewToggle`: rows/cards segmented icon buttons with `aria-pressed`, visible `title` + `sr-only` label, persisted via cookie and `router.refresh()`.
- `ActionGroup`: `flex flex-wrap items-center gap-2` on desktop, horizontal scrolling action row on mobile (`overflow-x-auto pb-1`).
- `AutoSubmitSelect`: Radix Select cannot submit directly; pair a hidden proxy input and `form.requestSubmit()` on value change, preserving accessible labels.

---

## 6. Page recipes (map dojo screens to these)

### 6.1 Dashboard

`PageHeader` → stat grid → two-column insight area (sections) → optional recent activity.

- Full width (`/dashboard` should be a full-width route).
- Metrics: active students, trials this week, classes today, overdue payments, attendance rate. Each `StatCard`/`ScoreStatCard` has a label, value, note/trend and semantic tone; missing values render `—`.
- Insight cards use `SectionCard`: charts with fixed chart palette and accessible summaries, segmented toggles (`aria-pressed`) for alternate views (score vs findings), `BarBreakdown` for risk/status distributions, coverage/freshness card with RAG rows and explicit freshness copy.
- Attention/triage lists can open a slide-over/sheet for detail instead of navigating away; use `useActionSheet` to restore focus.
- Lists below charts are capped ("Latest payments", "Upcoming gradings") with a "View all" link.
- Empty accounts and restricted permissions show `EmptyState`/`EmptyState compact` and hide gated actions.

### 6.2 List page (Students, Classes, Payments, Attendance)

`PageHeader` (actions) → optional stat strip → `FilterBar` → `DataTableShell`/`TableFrame` → `Pagination` (+ `ListPager` in trailing).

- Filters: search, status, class/instructor, date range, plan. Sort select + column sorting synced with URL.
- Scope controls (e.g. All / Active / Trial) are segmented buttons with `aria-pressed`, not links.
- Row: primary link on the name, secondary metadata below, status badge, amount/date aligned end.
- Actions: pencil/edit + ellipsis menu. Destructive actions confirm.
- Empty state differs for "no records" vs "no matches".
- Page size + toolbar paging as in Section 5 (`LIST_PAGE_SIZES`, default 10).
- On mobile: hide lower-priority columns (`hidden md:table-cell`), keep name/status/amount; table scrolls in `TableFrame`.
- Keep filters/page/page size in URL and detail-page back links; use `ViewToggle` for rows/cards where present.

### 6.3 Detail page (Student, Class, Payment)

`Breadcrumbs` → `PageHeader` (status badge in meta, actions) → tabs or sections → `SectionCard` per group.

- Header meta: status badge, membership plan, joined date, instructor.
- Tabs: Overview, Attendance, Payments, Notes, Documents. Sanitize `?tab=` against allowed tabs.
- Sections: profile/contact, membership, attendance summary, payment history, belt/grading history, notes.
- Use a timeline for attendance/grade history (dot + line, date in subtext).
- Destructive zone at the bottom (cancel membership, archive, delete) with confirmation.
- Back link preserves the list's filters, page and page size.

### 6.4 Create/edit page

`Breadcrumbs` → `PageHeader` → `SettingsSection` (or `SectionCard`) with the form.

- Two-column field grid on `sm+`, stacked on mobile, capped width inside the card.
- Every control via `FormField`; required fields marked; validate inline with `role="alert"`; first invalid field focused.
- Primary action at the bottom right (`SubmitButton` with `Save`); Cancel returns to detail/list preserving context.
- On success: toast + navigate to detail (create) or refresh (edit); no double spinner patterns.

### 6.5 Settings and admin forms

`PageHeader` → `SettingsSection` per group. Save per section in a consistent footer row.

- Dojo settings groups: Dojo details, Branding (logo light/dark, primary/secondary, radius, width, booking copy), Memberships & plans, Classes & schedule defaults, Notifications, Users & roles, Danger zone.
- Use `FormField` for every control; group fields `grid gap-4 sm:grid-cols-2`.
- Destructive resets/removals use `ConfirmDialog` with `formId`/`onConfirm`.
- Settings tables use `TableFrame embedded` + `FilterBar embedded` to avoid nested cards.
- Show field errors inline and as toast; keep help text below the field.

### 6.6 Public page (class schedule / trial booking)

- No internal sidebar. Plain header with logo + dojo name + language/theme if present.
- Public content uses `SectionCard` with flush sections; one section per class/day.
- 404 when disabled/unpublished; do not leak internal data.
- Keep the public header visually distinct from the internal shell but on the same tokens; expose `id="main-content"`.

### 6.7 Auth pages

- Centered card on the muted background; logo above; one primary action.
- SSO buttons (if any) are outline buttons with provider icons; a divider separates them from password login.
- Errors inline above the form; no toast-only validation.

### 6.8 Loading, empty and error states

- Add route `loading.tsx` using `PageSkeleton` presets (title, header, filters, table/cards/form).
- Add route `error.tsx` using `RouteError` with localized title/description/retry label.
- List empty states use `EmptyState` with `action` for next step; filtered empty states keep filters visible; compact inside cards/admin tables.
- Definitions/explanations use `InfoCallout`, not one-off tinted boxes.

---

## 7. Tables and lists

1. `DataTableShell` + shadcn `Table`; wrap in `TableFrame` (or `overflow-x-auto`) and set `busy={isPending}` while loading. Use `TableFrame embedded` inside settings sections.
2. Header cells uppercase, `tracking-label`. Sortable headers use `DataTableColumnHeader`; expose `aria-sort`; keep URL `sort` in sync with sort select.
3. Filters, page, page size and sort live in the URL. Back links preserve them.
4. Never let the page scroll horizontally; the table scrolls inside its wrapper.
5. Hide lower-priority columns on small screens rather than squeezing.
6. Row click is a convenience; the name link and edit button must also work.
7. Stop propagation on row menus and dialog content. For portal dialogs, guard row click with `event.currentTarget.contains(event.target)` so overlay clicks do not open the row behind it.
8. Progress: `ProgressBar` + numeric percentage; workflow tones semantic; score/compliance tones fixed RAG. Never colour-only.
9. Status: semantic badge with label; `ScoreBadge` for score cells; `ScoreRing` for card gauges.
10. Bulk actions: checkbox column, sticky action bar, selection limited to visible rows, cleared after a successful action; do not show bulk controls without permission.
11. Exports: export exactly the columns visible in the table; include a UTF-8 BOM; keep dates/amounts spreadsheet-friendly and localized consistently.
12. Keep long text `min-w-0`/truncate deliberately; let status labels wrap in cells; amounts/dates align end with `tabular-nums`.

### Optional: in-place list refresh (when lists are server-paged)

When a filter or page change should not reload the page chrome and the dojo lists are backed by server-paged queries:

- Use the shared controller hook `hooks/use-server-table.ts` (`useServerTable<TFilters, TResult>`): input `{ initialResult, initialFilters, load, syncUrl }`; returns `{ result, filters, error, isPending, refresh, getLatestFilters, formResetKey }`.
- Permission-checked server loader; latest-request-wins; URL sync via `replaceState` (trade-off: each refresh replaces the current history entry, so Back leaves the list rather than replaying every filter change, while the URL remains shareable and reload-safe).
- Route filter submits, column sorts, segmented scope switches, clear, page size and paging through the same `refresh`.
- Adopt a refreshed server result when no client load is in flight; on failure, restore applied filters and increment `formResetKey` so uncontrolled selects reset, and surface error via `useErrorToast`.
- Disable `ListPager`/toolbar paging while pending.
- Preserve the list's filter state when deriving detail-page `back=` links.
- Exception pattern: if clearing a scoped list changes a server-rendered subtitle and an in-place refresh would leave stale copy, use `router.push` to the unfiltered route (still a client navigation, no document reload). Keep only if the dojo has equivalent server-rendered scope copy.
- If the app is not built for this, keep full navigations; do not half-implement it.

---

## 8. Forms and feedback

- Every input has a visible `Label` via `FormField`; placeholders are hints, not labels.
- Help text sits **below** the control; errors sit below with `role="alert"`; wire `aria-describedby`/`aria-invalid` to the control (FormField handles direct children and render-prop children).
- Errors appear inline next to the field, and the first invalid field receives focus. Server validation also calls `toast.error` via the shared hook; no validation toast-only flows.
- Disable submit while pending; use `SubmitButton` (one `Loader2` spinner pattern, optional leading icon). Do not add per-button bespoke spinners.
- Button icon vocabulary: `Plus` (new), `Columns2` (compare where applicable), `Upload`/`Download` (import/export), `Send` (bulk send), `Save` (save), `Pencil` (edit), `Trash2` (delete), `SlidersHorizontal` (filter), `RotateCcw` (reopen/restore), `FileDown` (PDF), `ExternalLink` (open), `CircleCheck`/`OctagonX` (toast demo actions). Icons are `aria-hidden="true"`; action buttons keep their text label.
- Keep field grids 2 columns on `sm+`, stacked on mobile; cap field width inside wide/full cards.
- Destructive forms use `ConfirmDialog` with `formId`; menu/hidden-input actions use `onConfirm`; confirm disappears/hides when unauthorized.
- Server Actions feeding `useActionState` must not call `revalidatePath` for the current route on Node ≥ 23; let `useActionFeedback`/`useFormToast` refresh and toast. Actions called outside that flow may revalidate.
- On success, refresh the visible view (hook `router.refresh`) so tables/lists do not show stale rows; toast success short and past tense.
- Key-based remount (`key={appliedValue}`/`formResetKey`) for uncontrolled selects/inputs when applied value changes.
- Keep sheets/dialogs accessible: title + description, `form` id footer wiring, focus return (`useActionSheet`), close on `state.ok` with effect.

---

## 9. Dojo status vocabulary (semantic, not decorative)

These values come from the Prisma enums. Map labels to tones; never invent a second vocabulary. States like "overdue", "full", "waitlist" or "low attendance" are **derived** (date/count based), not stored enums — label them clearly and compute them in one place.

**Families:** workflow/attendance/enrollment/campaign states use semantic tokens; incident **severity** is a risk/severity data indicator and uses the fixed RAG palette; belt rank is a neutral chip with its own colour dot. Never use RAG for workflow status/progress or semantic colours for severity.

| Domain | Stored values | Tone |
| --- | --- | --- |
| Student (`StudentStatus`) | `TRIAL` | info |
| | `ACTIVE` | success |
| | `INACTIVE` | muted |
| | `ALUMNI` | neutral |
| Trial pipeline (`TrialStage`) | `NEW`, `CONTACTED` | info |
| | `FIRST_CLASS` | accent / info |
| | `CONVERTED` | success |
| | `LOST` | muted |
| Class session (`SessionStatus`) | `SCHEDULED` | info |
| | `CANCELLED` | muted |
| Attendance (`AttendanceStatus`) | `PRESENT` | success |
| | `LATE` | warning |
| | `ABSENT` | destructive |
| | `EXCUSED` | muted |
| Enrollment (`EnrollmentStatus`) | `ACTIVE` | success |
| | `PAUSED` | warning |
| | `ENDED` | muted |
| Invoice (`InvoiceStatus`) | `OPEN` | info; warning/destructive only when past due (derived) |
| | `PAID` | success |
| | `VOID` | muted |
| Grading event (`GradingEventStatus`) | `OPEN` | info |
| | `CLOSED` | muted |
| Grading outcome (`GradingOutcome`) | `PENDING` | info |
| | `PROMOTED` | success |
| | `ABSENT` | warning |
| Incident severity (`IncidentSeverity`) | `MINOR` | RAG green (low) |
| | `MODERATE` | RAG amber (medium) |
| | `SERIOUS` | RAG red (high) |
| Incident status (`IncidentStatus`) | `OPEN` | warning |
| | `CLOSED` | muted |
| Campaign (`CampaignStatus`) | `QUEUED` | info |
| | `SENDING` | warning |
| | `SENT` | success |
| Belt rank | White → Black | neutral chip with the belt's own colour dot + text label. **Never** use success/danger to imply rank quality. |

Rules:

- Workflow badge: `bg-{semantic}/10 text-{semantic}-text` (small text), never solid `bg-success` for labels. RAG badge: `bg-[var(--rag-red)]/10 text-[var(--rag-red-text)]` etc.
- Always include the text label; colour is additive.
- Cancelled sessions, lost trials and ended enrollments are **muted**, not destructive. Reserve destructive for incidents/absences and genuine failures.
- Risk/severity colours are legitimate for incidents and compliance only, never for chrome, navigation, buttons or workflow progress.
- Metadata (class level, tags, membership plan codes, belt discipline codes) stays neutral `secondary`/`outline` unless it is a true status.

---

## 10. Responsive, accessibility, i18n

### Responsive

Check **390, 768, 1024, 1280, 1440**.

- No page-level horizontal overflow; tables scroll inside `TableFrame`.
- Page-header actions wrap below the title.
- Stat grids: 1 / 2 / 4 columns (or 3 where intentional); never squeeze.
- Long names/notes: `min-w-0`, `truncate` deliberately; never clip status or amount.
- Sidebar collapses to a drawer; trigger stays reachable.
- Both global width settings/route minimums: verify Constrained, Wide and Full; forms on wide/full pages cap fields.
- Action groups scroll horizontally on mobile rather than overflowing.

### Accessibility

- Skip link lands on `id="main-content"`; internal `PageMain` and public/style-guide mains provide it.
- Icon-only buttons have `aria-label`/sr-only labels; decorative icons `aria-hidden="true"`.
- Focus is always visible (ring token). Shared `Link`/base anchors have focus rings; `Button asChild` excludes double outlines. Test dialogs, sheets, menus, selects, tables and keyboard command palette.
- Use `aria-sort` on sortable table headers; `aria-pressed` on toggles/scope buttons; `aria-live="polite"` on pagination summaries; `role="alert"` on inline errors; `aria-busy` on busy tables; `role="img"` + accessible label/summary on charts; `role="progressbar"` with aria values on progress bars.
- Dialogs/sheets must have title and description; destructive confirmation must actually submit (`formId`/`onConfirm`); focus returns to trigger after sheet close; portal content stops propagation.
- Do not rely on colour alone for status, progress, score or belt rank; pair with label/number/icon.
- Tinted labels use `*-text` tokens; check custom primary contrast in both themes.
- `Skeleton`/`PageSkeleton` are decorative (`aria-hidden="true"`); no meaningful content inside.
- `dir="auto"` on user-authored names/descriptions (breadcrumbs, table names, markdown) so mixed-direction content renders correctly.

### i18n (localized app)

- Cookie-based/framework locale, no hardcoded strings on production surfaces. `/style-guide` is the English-only developer showcase exception.
- Keys identical across all locale catalogs; ICU plurals and formatted dates/numbers (`useFormatter`/`getFormatter`, not fixed `formatDate` en-GB).
- Logical properties: `ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start/end`, `border-s/e`; no physical `ml/mr/pl/pr` for new work.
- Arabic sets root `dir="rtl"`; `--label-tracking` becomes 0; test at least one RTL screen when changing shared layout.
- Translator name is `translate` in mitch-dojo (never `t`); reference uses `translations`.

---

## 11. Branding settings page (dojo admin)

`PageHeader` → `SettingsSection` "Branding":

- Logo upload (light and dark variants), preview, remove (confirm), max size/type validation; keep the fixed-width header area so layout does not jump. Dojo also has email logo variant/booking copy — keep these in the same settings group if already present.
- Primary colour picker with hex input and preview; derives button/ring/sidebar/tint contrast automatically.
- Secondary colour picker with hex input and preview.
- Border radius: number input **0–16**, default **10**, validation inline.
- Page width: **Constrained**, **Wide** or **Full width** only.
- Save button; success/error toast; use `useActionFeedback`.
- Preview must use the real tokens so the user sees button/link/sidebar effects in both themes.
- Reset to defaults is destructive → confirmation.
- Validate hex before saving (lowercase/normalise) and reject invalid values inline.
- Do not add RAG/score/status/belt colour controls here.
- Do not let branding leak into charts, status badges or belt colours.
- Keep `ThemeTokens` rendering the derived CSS variables; default surface/neutral palette stays fixed.

---

## 12. Common review misses (fix these proactively)

These are the recurring defects found across the reference app; check them in every batch:

1. A leaf component rebuilt with `Card` instead of `SectionCard`; or `SectionCard`/`TableFrame` nested inside another card.
2. Status badges using RAG/raw colours for workflow status, or semantic colours for severity/scores.
3. Tinted labels using `text-success`/`text-primary`/base RAG values instead of `*-text` contrast tokens.
4. Raw `<button>`/`<a>` where shared `Button`/`Link` is expected; button with icon but no text label (except icon-only with `aria-label`).
5. Hardcoded UI strings after a restyle; translator named `t`; unlocalized dates/plurals; key parity broken.
6. Filters/search/pagination dropping existing URL params, not resetting to page 1, or not clamping out-of-range pages.
7. Uncontrolled selects keeping stale values after navigation (missing key remount/`formResetKey`).
8. `ConfirmDialog` without `formId`/`onConfirm` (delete silently does nothing), or hidden inputs placed outside the form.
9. Submit buttons without pending state, or two spinner patterns on one page; bespoke spinner instead of `SubmitButton`/`Loader2`.
10. Toast restyled locally instead of shared `Toaster`; using base/composite tokens instead of high-contrast toast tokens.
11. Table header/body responsive class mismatch; table not wrapped in `TableFrame`/`overflow-x-auto`; page scrolling horizontally at 390.
12. Page-header actions overflowing instead of wrapping; page adding its own `max-w-*` wrapper; adding a fourth width mode.
13. Empty state showing "no records yet" while filters are active; using `compact` incorrectly; missing `action`.
14. Row click opening an editor behind a dialog/sheet (missing propagation guard/portal `contains` guard).
15. Progress/score shown as colour only; `ProgressBar` without label/value; chart without accessible name/summary; single-point chart hidden.
16. Back links losing filters/page/page size; in-place refresh not updating URL/back context; server snapshot losing applied filters or race results.
17. Export columns not matching screen; CSV without UTF-8 BOM; dates/amounts not spreadsheet-friendly.
18. Sheet missing `SheetDescription`/title/footer `form` wiring/focus return; `PageSkeleton` not `aria-hidden`; ad-hoc error UI instead of `RouteError`.
19. FormField not wiring `aria-describedby`/`aria-invalid`; help text above control or error missing `role="alert"`; missing visible label.
20. Logo replacement/removal leaving the old file behind; exposing student photos/attachments publicly (the dojo brand logo is intentionally public for unauthenticated pages, student photos/attachments are not).
21. Physical `ml/mr/pl/pr` classes, missing `dir="auto"`, or non-zero `--label-tracking` in RTL.
22. `useActionState` action calling `revalidatePath` on the current route (stuck pending/ResponseAborted) or missing refresh after write.

### Found in the mitch-dojo audit (2026-12-12; rechecked 2026-12-27)

- `app/globals.css` is still the default shadcn neutral theme: missing `--primary-text`, `--success-text`, `--warning-text`, `--destructive-text`, `--info`, `--info-text`, `--rag-blue`, `--rag-*-text`, toast tokens, `radius-header`, `--label-tracking`/`tracking-label`, and `--font-subtext`. Port Phase 0.1 before restyling pages. Keep `--highlight`/`--highlight-foreground`, `--app-header-height`, chart palette and logos.
- `lib/theme-tokens.tsx` is old: no contrast helpers/derived `--primary-text`, no dark accent lightening, no shared test coverage. Replace with the reference contrast helpers/tests.
- `components/page-main.tsx` only supports `constrained`/`full`; add `lib/page-width.ts` with `constrained`/`wide`/`full` and route minimums/tests; add Wide to the Appearance selector/settings schema (radius 0–16 already exists).
- `components/stat-card.tsx` is built on `Card`, uses base RAG colours for trend arrows and has no tone/icon/note/href/trendPolarity; replace with the token card and keep `ScoreStatCard` for RAG scores.
- `components/empty-state.tsx` still carries old vendor/assessment/framework icons and lacks the icon tile/action slot; add dojo icon keys and remove leftover reference keys.
- `components/pagination.tsx` has no range summary, variant, clamping or `onPageChange`.
- `components/ui/form-field.tsx` does not pass `aria-invalid`/describedby to controls and puts help text above the control; replace with the render-prop API.
- `components/progress-bar.tsx` has no tone/label/role/aria values and no `StackedProgressBar`.
- `components/ui/combobox.tsx` needs the accessible label/`aria-describedby`/`aria-invalid` and hidden-input contract from the reference.
- `components/ui/sonner.tsx` lacks the shared inverse success/error surfaces, semantic icons and larger rounded card.
- `components/confirm-dialog.tsx` lacks rich description/`onConfirm`/controlled open/`confirmDisabled`/stopPropagation.
- `components/page-skeleton.tsx` is the old subset; add `Breadcrumbs`, `Header`, `FormCard`, `FieldGrid`, `Content`, `aria-hidden` wrapper.
- `components/search-input.tsx`, `breadcrumbs.tsx`, `view-toggle.tsx`, `action-group.tsx`, `auto-submit-select.tsx` exist but need alignment with reference behavior (query preservation, `dir="auto"`, focus/ARIA details).
- `hooks/` has `use-action-feedback`, `use-action-sheet` (with `useSheetTriggerFocus` for manager/list sheets), `use-url-filters` (shared `SearchInput`/URL-synced client filters), `use-form-toast` and `use-mobile`; add `use-error-toast` and `use-server-table` only when adopting those patterns. (`use-server-table` remains intentionally unused.)
- ~~`/style-guide` is still a `Card`-based showcase; rebuild it after the composites and tokens are ported (Phase 0.4).~~ Resolved: `/style-guide` was rebuilt to parity with the reference guide (foundations, icon-led buttons, status vocabulary, scores/rings/trend chart, forms, tables, overlays, empty states, patterns, accessibility/RTL, content rules).
- `app/(internal)/layout.tsx` uses physical `mr-2`; use `me-2` for RTL. Confirm the shared `Toaster` and `ThemeTokens` are mounted in the root/layout (dojo already mounts `Toaster` in the internal layout).
- The dojo keeps **light and dark logos**; both must be handled, and the brand logo is public by design while student photos/attachments are not.
- Dojo's translator is `translate`; preserve it and keep all locale catalogs key-identical.

---

## 13. Definition of done

A page or batch is done only when the checklist passes:

- [ ] Uses tokens; no raw hex, arbitrary spacing/radius, or inline styles.
- [ ] Each colour stays in its family: RAG for data, semantic for workflow/feedback, neutral for metadata; workflow never uses `rag-*`; severity/scores never use semantic tokens.
- [ ] Uses the shared composites; no rebuilt header/card/table shell; no nested cards (`TableFrame embedded`/`FilterBar embedded` where appropriate).
- [ ] Card padding `p-6`, radius follows the setting (0–16, default 10), page width from `PageMain` (no page-level `max-w-*`; no fourth width mode).
- [ ] Typography matches the scale; Poppins/Geist roles are correct; numbers use `tabular-nums`.
- [ ] Light and dark modes both read correctly; custom primary/secondary contrast holds.
- [ ] 390 / 768 / 1024 / 1280 / 1440 checked; no page overflow; both Constrained/Full and Wide route resolutions checked.
- [ ] Sorting, filters, page size, paging, view toggle, row links and empty states still work.
- [ ] Back links preserve filters, page and page size; in-place refresh keeps URL/back context correct.
- [ ] Mutations refresh the visible view; toasts are consistent; no stale rows.
- [ ] Unauthorized controls are hidden; server-side authorization is intact; bulk actions respect permissions.
- [ ] Destructive actions confirm (`formId`/`onConfirm`) and actually submit.
- [ ] Labels, help/error wiring, focus, dialog/sheet titles/descriptions, contrast, charts, aria attributes and keyboard traversal checked; `dir="auto"` and logical properties checked.
- [ ] Loading skeletons use `PageSkeleton`; errors use `RouteError`; empty states distinguish first-run vs filtered.
- [ ] All new production strings translated (if localized); key parity holds; ICU plurals/date formatting used.
- [ ] `typecheck`, `lint`, formatter and build pass; relevant unit/integration/Playwright tests pass.
- [ ] Live `/style-guide` (and its relevant tests) updated if a token, component or pattern changed (dojo keeps no separate `STYLEGUIDE.md`).
- [ ] Old markup removed; no dead code, commented-out blocks or TODOs.

---

## 14. Page worksheet

Confirm the route list against the dojo repo before starting; tick each row as it passes Section 13.

**Width column:** `Full*` = forced full-width route (always full; includes `ADMIN_ROUTES` for `/admin` and descendants); `Wide min` = at least wide when the global setting is Constrained (Wide/Full settings raise it, and route prefix matching may raise descendants); `Constrained` = uses the global setting (Contained by default). Forms inside Wide/Full pages cap fields inside the card. Update `FULL_WIDTH_ROUTES`/`ADMIN_ROUTES`/`WIDE_ROUTES` in `lib/page-width.ts` to the agreed dojo list; prefix entries affect descendants.

| Area | Route | Recipe | Width | Key elements |
| --- | --- | --- | --- | --- |
| Dashboard | `/dashboard` | Dashboard | Full* | stat grid, risk/attendance/revenue insight cards, today's sessions, trials/overdue alerts, coverage/freshness |
| Students | `/students` | List | Wide min | search, status, location, plan; table; view toggle; import/export; new |
| | `/students/new` | Create | Wide min (or exact Constrained if not using prefix) | student form, photo, location, memberships |
| | `/students/[studentId]` | Detail | Wide min | tabs: overview, attendance, payments, belts, notes, documents; edit, invoice, archive |
| | `/students/[studentId]/edit` | Edit | Wide min | same form as create |
| | `/students/households` | List | Wide min | households, billing contact, members |
| | `/students/import` | Import | Wide min (or exact Constrained) | upload, preview, confirm |
| Classes | `/classes` | List | Wide min | courses, filters, view toggle, new |
| | `/classes/new`, `/classes/[courseId]/edit` | Create/Edit | Wide min (or exact Constrained) | course form, schedule, trainers |
| | `/classes/[courseId]` | Detail | Wide min | schedule, roster, sessions, actions |
| | `/classes/schedule` | Calendar | Wide min | weekly timetable, filters |
| | `/sessions/[sessionId]` | Detail | Constrained/wide | roster, attendance marking, notes |
| Attendance | `/attendance` | Roster/List | Wide min | date/class filters, mark present/late/absent/excused |
| | `/attendance/import` | Import | Constrained/wide | backfill CSV, preview |
| Belts | `/belts` | List | Wide min | disciplines, ranks, progression, import |
| | `/belts/[disciplineId]` | Detail | Wide min (or exact Constrained) | ladder, eligible students, progression |
| | `/belts/[disciplineId]/gradings` | List | Wide min | grading events, status |
| | `/belts/[disciplineId]/gradings/[eventId]` | Detail | Wide min | snapshot, bulk outcomes |
| | `/belts/import` | Import | Wide min (or exact Constrained) | belt history CSV |
| Memberships | `/memberships` | List | Wide min | plans, enrollments, import |
| | `/memberships/import` | Import | Wide min (or exact Constrained) | enrollment CSV |
| | `/memberships/invoices` | List | Wide min | status/date/location filters, overdue derived, export |
| | `/memberships/invoices/[invoiceId]` | Detail | Wide min | lines, payments, PDF, void |
| Trials | `/trials` | Pipeline | Wide min | stage filters, conversion |
| Trainers | `/trainers` | List | Wide min | roster, verifications, assigned classes |
| Incidents | `/incidents` | List | Wide min | severity (RAG)/status/location, accident book |
| | `/incidents/[incidentId]` | Detail | Wide min | report, people, attachments |
| Compliance | `/compliance` | List | Wide min | outstanding agreements, medical |
| Analytics | `/analytics` | Dashboard | Full* or Wide min | attendance, revenue, retention charts |
| Reports | `/reports` | Reports | Wide min | attendance, celebrations, revenue; PDF/export |
| Profile | `/profile` | Settings | Constrained | account, password |
| Admin | `/admin/general`, `/admin/appearance`, `/admin/storage`, `/admin/locations` | Settings | Full* | grouped settings sections |
| | `/admin/users`, `/admin/roles`, `/admin/sign-in` | Settings | Full* | access control, tables |
| | `/admin/memberships`, `/admin/scheduling`, `/admin/communication`, `/admin/documents`, `/admin/verifications`, `/admin/templates`, `/admin/email`, `/admin/breaks` | Settings | Full* | operational settings |
| | `/admin/email-log`, `/admin/audit` | Logs | Full* | filters, table, retention |
| | `/admin/campaigns` | List | Full* | campaigns, audience, status |
| | `/admin/learning`, `/admin/learning/[pageId]`, `/admin/learning/preview/[pageId]` | Content | Full* | pages, editor, preview; hidden when learning content is disabled |
| | `/admin/health` | Status | Full* | health checks, update state |
| Public | `/` | Landing | Constrained | public home, booking CTA |
| | `/book` | Booking | Constrained | trial booking form |
| | `/checkin/[token]` | Check-in | Constrained | QR self check-in |
| | `/portal` | Portal | Member shell (fixed `max-w-5xl`) | shared learner header, six URL-backed tabs (Overview, Classes, Progress, Billing, Documents, Details), self-service contact details, digital signing, legacy section-hash redirects |
| | `/portal/sign-in` | Portal sign-in | Constrained | standalone member account password/SSO/magic-link sign-in |
| Learning | `/learn` | Content list | Learning shell (locked constrained `max-w-6xl`) | published learning pages |
| | `/learn/schedule` | Schedule | Learning shell (locked constrained `max-w-6xl`) | class timetable |
| | `/learn/[slug]` | Content | Learning shell (locked constrained `max-w-6xl`) | article/page |
| | `/learn/login`, `/learn/invite/[token]`, `/learn/auth/*` | Auth | Constrained | learner access, magic link |
| | `/learn/account` | Account | Member account shell (fixed `max-w-4xl`) | profile, linked members, password |
| Auth | `/login`, `/forgot-password`, `/reset-password`, `/setup` | Auth | Constrained | cards, SSO, first-run |
| Reference | `/style-guide` | Showcase | Constrained | all ported composites and tokens |

---

## 15. Appendix

### A. Class recipes

**Page frame**

```tsx
<PageMain pageWidth={appearance.pageWidth}>
  <div className="flex flex-col gap-6">…</div>
</PageMain>
```

`PageMain` already applies `flex-1 p-6` and the resolved width class; do not repeat `max-w-*` in the page. On a public page without the shell, use `id="main-content"` and a constraining wrapper.

**Card**

```tsx
<section className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm">
  <div className="border-b border-border/60 px-6 py-4">
    <h2 className="text-base font-semibold">…</h2>
    <p className="mt-0.5 text-sm text-muted-foreground">…</p>
  </div>
  <div className="p-6">…</div>
</section>
```

Prefer `<SectionCard>` over hand-writing this shell.

**Page header**

```tsx
<div className="flex flex-wrap items-center gap-3 rounded-header bg-muted/70 p-3">
  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-muted-foreground shadow-sm">
    <Users className="size-5" aria-hidden="true" />
  </div>
  <div className="min-w-0 flex-1 basis-60">
    <h1 className="text-2xl font-semibold tracking-tight">Students</h1>
    <p className="mt-0.5 text-sm text-muted-foreground">Manage members and trials.</p>
  </div>
  <div className="ms-auto flex flex-wrap items-center gap-2">…actions…</div>
</div>
```

Prefer `<PageHeader>`; this is the markup it owns.

**Filter label**

```tsx
<FilterField label="Status" htmlFor="status">
  <Select name="status" defaultValue={status}>…</Select>
</FilterField>
```

**Status badge**

```tsx
<span className="inline-flex items-center rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success-text">
  Active
</span>
```

For RAG severity/risk use the fixed tokens and their `-text` variants, e.g. `bg-[var(--rag-red)]/10 text-[var(--rag-red-text)]`.

**Table wrapper**

```tsx
<TableFrame>
  <Table>…</Table>
</TableFrame>
```

or `<TableFrame embedded>` inside a `SettingsSection`.

**Destructive confirm**

See Section 5 (`ConfirmDialog`), always with `formId` (or `onConfirm` for hidden-input flows).

### B. Dojo metric suggestions

- Active students (membership = active).
- Trials booked / converted this month.
- Classes today / this week.
- Attendance rate (present + late ÷ rostered).
- Overdue payments (count + amount).
- Gradings due / passed this cycle.
- Retention (active at month end ÷ active at month start).

Tones: active → accent, trials → info, overdue → danger, attendance healthy → success, grading due → warning. Score/compliance metrics use RAG via `ScoreStatCard`/`ScoreBadge`/`ScoreRing`; incident severity uses fixed RAG; workflow/progress uses semantic tones only.

### C. What not to do

- Do not copy Mitch‑Risk domain components (vendors, assessments, risk register) into the dojo app. Copy the **patterns**, not the entities.
- Do not carry over RAG/score semantics into workflow status or belt rank; do not use semantic tokens for severity/scores.
- Do not add a fourth page-width mode or per-page `max-w-*` wrappers; only Constrained (72rem), Wide (96rem), Full.
- Do not treat RAG, status or belt colours as branding controls; do not expose them in Appearance.
- Do not introduce a second toast library, icon set, or table library.
- Do not restyle a page and leave the old CSS/markup in place.
- Do not make screenshots the deliverable; the code, live style guide and the checklist are the deliverable.
- Do not hand-edit token values in components when a `ThemeTokens`/token class exists.
