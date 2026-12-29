# Learning Content & Menus

Staff build the learning portal from **Admin → Learning**. The page tree is the menu: groups, pages, ordering, and rank rules are all edited in one place.

## Getting started

When the portal is still being set up, **Admin → Learning** shows a **Get started** checklist above the health panel and page tree. It tracks publishing the first page, setting a home page, optionally adding a schedule page, linking a student's disciplines and locations, configuring email, and inviting the first learner. Each row links to the place to complete it (the schedule step is marked **Optional**) and the checklist disappears once the required steps are complete. Only items permitted for the signed-in staff member are shown.

The **Pages** and **Learners** tabs split authoring from onboarding: **Pages** holds the checklist, health panel, new-page form and page tree; **Learners** shows active/trial students, their linked accounts and pending invites, with search and access-state filters.

## Building the tree

- **Page** — a real content page at `/learn/<slug>`.
- **Group heading** — a dropdown label with no page of its own (for example "Your Journey" or "Curriculum").
- Pages can contain other pages. The tree supports four levels (for example Curriculum → Kata → Open Hand / Closed Hand → Page). The page tree starts with groups **collapsed** — use the chevron on a row (or **Expand all** / **Collapse all**) to show its children; expanded rows are remembered in this browser. Every row has an explicit **Edit** button (or **View** when you only have read access). Use **Add child** on a row to create a child with that page already selected as the parent and the new-page form focused at the top. Parent selectors follow the same depth-first order as the tree.
- New pages are appended to the bottom of their level; use **Order** or the **Up / Down** controls to arrange siblings.
- **Show in menu** off keeps a page reachable by link without listing it; its children are hidden from the menu with it.
- The school's **Home page** is set from a published page ("Set as home"); it becomes `/learn` for learners and is not repeated as a separate tree entry. Its child pages appear at the top level of the menu.

## Drafts, authors and publishing

- Every new page starts as a **Draft**.
- `learning:author` (Trainers by default) can create and edit draft pages.
- `learning:manage` (Admin, or a custom role) publishes, unpublishes, reorders, deletes, and can edit published pages.
- A published page cannot sit under a draft parent; publish the parent first.
- URLs are stable when a page moves. Slugs are generated from the title on creation and can be edited. Route names used by the portal (`login`, `account`, `invite`, `auth`, `schedule`, `search`) are reserved; an auto-generated slug adds `-page` (for example "Schedule" becomes `schedule-page`) and a manually entered reserved slug is refused.

## Schedule page

Add a **Schedule page** once (Type: *Schedule page*). It takes the fixed route `/learn/schedule` and needs no URL slug or body. Learners see their weekly timetable and the classes coming up over the next two weeks, with a **Download calendar** button for an `.ics` file.

- **Context label** — above the timetable the page names the active child and their linked disciplines and dojos (for example "Maya Patel · Karate, Jujitsu at Main Dojo, Northside Dojo"). Switching child in the header reloads that child's timetable; the staff preview shows the previewed student's context too.
- **Cancelled classes** — upcoming classes include cancelled sessions, muted with a **Cancelled** label and strikethrough (scheduled sessions carry a **Scheduled** label). The `.ics` download includes the same two weeks of sessions, marking cancelled ones with `STATUS:CANCELLED` and a "Cancelled:" summary prefix so calendar apps show the cancellation instead of silently dropping it. Portal upcoming classes and the "next class" shortcut still ignore cancelled sessions.
- **Not linked yet** — a learner with no linked discipline or location (or only one of the two) sees an actionable explanation asking the dojo to link at least one discipline and location to the student record, instead of an empty grid.

The timetable is derived from the learner's record, not from a separate enrollment: every active course in the **disciplines** they train at the **locations** they attend appears. To add a learner to a class, assign the discipline and location on the student record. Adding a discipline or location is how a learner "joins" a class; a future per-course enrollment feature can tighten this.

- Only one schedule page can exist; once one exists the Schedule option is disabled in the new-page form and on every other page's editor, with a note that a schedule page already exists. The existing schedule page keeps its type, and the server still refuses a second one.
- A schedule page cannot contain other pages; move or delete its children first before converting a page into one.
- Rank rules, drafts, publishing and "show in menu" work exactly as for content pages.
- The schedule page title and summary appear above the timetable; add the explanation to the summary rather than the body.
- A learner with no disciplines or locations yet sees a "not linked" message instead of an empty table.

## Rank rules

A page can list one or more **discipline + minimum rank** rules:

- No rules — every signed-in learner can open the page.
- One passing rule is enough (any-of).
- If the learner trains a listed discipline but is below the rank, the menu shows the page **locked** with "Available at Red Belt"; the page itself refuses to show its body and shows a gate instead.
- If the learner trains none of the listed disciplines, the page is **hidden** from the menu and a direct URL returns 404.
- Rules on a parent apply to its children; a locked parent locks the subtree.
- A learner with no belt yet in an enrolled discipline is treated as below any minimum.

## Specific students

Below the rules, **Specific students** grants the page to named students regardless of their rank. This is for material a student should see ahead of their next grading, or for a one-off briefing:

- A granted student opens the page even when a rule would lock or hide it.
- Rank rules still apply to every other learner, and rules on parent pages still apply.
- The student must already have (or later receive) a member account; grants without an account are harmless.
- Use the filter box to find a student quickly; each row shows the student's disciplines and, for staff with `students:view`, their email as a subtitle (and the filter searches them) so duplicate names are easy to tell apart. Selection is saved with the page.

## Preview

The page editor and preview use the standard page header with breadcrumbs/back links, status badges, and icon-led actions such as **Preview**, **Publish**, and **Set as home** (shown only when it applies). The editor header is sticky and carries a **Save page** action alongside the page status actions; the form is split into **Page details**, **Page body**, **Who can open this page** and **Specific students** cards, with Save also available at the bottom of the form. Editing any field, the Markdown body, rules or student grants shows an **Unsaved changes** badge with a note that **Preview** shows the last saved version, and warns before leaving the page (reload, tab close or in-app navigation). Read-only viewers see a callout explaining why the page cannot be edited instead of disabled fields. **Preview** opens the page as a selected active student and shows whether it is visible, locked, or hidden. The student picker shows the selected student's current ranks (discipline and belt, or "enrolled" with no belt yet), and a **Why visible?** card explains the outcome from real data: draft status, specific student grants, each rank rule with the student's current belt and whether it passes, the required rank for locked pages, and any blocking parent page. A **Try other states** section links to real active students whose access produces a different state (Visible / Locked / Hidden) when such students exist. The page renders inside the learner shell and navigation built from the selected student's real menu, clearly marked as a staff-only preview (draft pages are labelled as not visible to learners). The editor warns about limited YouTube embeds with a callout, and **Remove unused images** asks for confirmation before cleaning up uploads.

## Images

Images uploaded in the editor are stored privately and served through an authenticated route. They only load for staff previewing the page or for a learner whose linked student can view the page. Copying an image URL does not make it public.

## Video

A content page can carry one **unlisted YouTube** video above the body: paste a `youtube.com/watch`, `youtu.be`, `shorts` or `embed` link (or the 11-character video id) in the **Video** field. Self-hosted video is not supported, so the deployment stays lightweight. The embed uses `youtube-nocookie.com`.

To place videos **inside** the page (and add more than one), paste a YouTube link on its own line in the page body. A paragraph containing only a YouTube link is rendered as an embedded player; ordinary links elsewhere stay links.

Unlisted means *private only by link*: anyone who has the URL can watch it. Do not put confidential member information in an unlisted video.

## Centering and text color

The editor toolbar adds two layout buttons, next to the formatting controls:

- **Center block** inserts:

  ```markdown
  :::center
  Enter items to be centered
  :::
  ```

- **Text color** opens a palette. Pick a swatch, or enter a hex colour in the
  custom field, and the selected text is wrapped:

  ```markdown
  :color[your text]{color="#c81e1e"}
  ```

Select the text before using **Text color**; it only wraps existing text, so
clicking it with a bare cursor asks you to select something first. Bold,
italic, and links inside the selection are preserved. **Center block** can be
used with or without a selection; with no selection it inserts placeholder text
for you to edit.

Both are ordinary Markdown directives, so they stay readable in the source and
render as a centered block or a colored `<span>` for learners. A `:::center`
block also centers block media inside it (images, tables, video embeds). Only
3- or 6-digit hex colours are accepted; anything else shows a reminder rather
than being written into a style. Text color is inline, so it applies within
one paragraph - selections spanning paragraphs or containing unmatched
brackets show a reminder instead of inserting a broken directive.

The **Highlight** button is a single, fixed yellow style — the editor library
does not offer a highlight palette. Use **Text color** when you need a
different colour. Highlighted text renders as marked text on the learner page;
in Source mode it appears as `==text==`.

Use colour sparingly and check contrast in both light and dark mode — the rest
of the page uses theme tokens.

## Editing modes and shortcuts

- **Rich text / Diff / Source** switch the editing surface. Diff compares the
  current draft with the page as it was when you opened it; Source shows the
  raw Markdown, which is useful for pasting prepared content.
- **Ctrl+B**, **Ctrl+I**, and **Ctrl+U** (Cmd on macOS) bold, italicise, and
  underline the selected text.
- The formatting toolbar sticks below the page header and save bar while you
  scroll through a long page body, so the formatting, colour and layout menus
  stay available.
- Global single-key create shortcuts (**S/C/P/I**) and **?** are ignored while
  the rich-text/MDX editor has focus (including contenteditable, textboxes and
  `designMode`), while a dialog or sheet is open, and for modifier, shift or
  repeated key presses, so typing in the editor never navigates away. **Ctrl/⌘+K**
  still toggles the command palette from ordinary inputs.

## Version history

Saving a page clears the **Unsaved changes** badge and the leave-warning once the save completes (unless further edits were made while it was saving); the editor's initial mount or Markdown normalisation never re-marks a freshly saved or restored page as dirty. Every saved page edit is recorded in **Version history** at the bottom of the page editor (the most recent 20 are shown; up to 50 are kept). Each entry names the version, page title, who saved it (when recorded) and when; the latest entry is marked **Current**. Staff who can edit the page can **Restore** an earlier version: restoring applies that saved content, rules, student grants and saved menu position as a new version (the current version stays in history), validates that referenced parents, belts, slugs, students and the four-level tree depth still allow it, and is audited. The confirmation notes that unsaved editor changes will be discarded, and restoring an old body cannot bring back image files removed later. Read-only viewers can see the history but cannot restore. Deleting a page removes its history with it.

## Unused images

If an uploaded image is never inserted, or is later removed from the body, it stays in storage. The editor shows **Remove N unused images** when the saved body no longer references an upload; confirm to delete those files. Deleting a page removes all of its images automatically, and the scheduled orphan sweep is the backstop.

## Menu health

Admin → Learning shows structural warnings above the tree: a published page under a draft parent, an empty published group, a tree deeper than four levels, more than one schedule page, a missing or unpublished home page, a rule whose rank no longer exists, or a published Schedule page when no active/trial student has both a discipline and a location linked (meaning no timetable can be derived yet). Each warning links to the page to fix where a direct fix exists (the missing-student-links schedule warning opens Students only for roles with student edit access); warnings do not block publishing.

## Permissions

| Permission | What it allows |
|---|---|
| `learning:view` | Open Admin → Learning, preview pages and view version history; with `students:view`, open the **Learners** tab and see student emails in the grant picker |
| `learning:author` | Create and edit drafts and restore draft versions |
| `learning:manage` | Publish, reorder, delete, restore published versions, set the home page, edit published pages, disable/delete member accounts |

## Home and empty states

If no home page is set, `/learn` uses the first visible published page. If nothing is published yet, learners see a friendly "no learning content" message.

The home page keeps its editable content and constrained layout, with a learner dashboard strip placed directly under the page header:

- **Greeting and current ranks** — the active student's name and their current belt per enrolled discipline (from the same learner-rank helper that evaluates page rules).
- **Continue** — picks up the last viewed unlocked content page for the active child (remembered in a per-student cookie) and falls back to the first unlocked content page in visible menu-tree order when there is no recent page or it is no longer available. This is a resume marker, not completion tracking.
- **Your schedule** — the next upcoming class and a link to `/learn/schedule`, shown only when the Schedule page is published and unlocked for the active student. It is hidden when no schedule page is visible, and never bypasses the schedule page's rank rules.

Locked menu items show the lock icon plus a visible line naming the rank they need (for example "Available at Red Belt (Karate)"), so the requirement is readable without hovering; the mobile menu uses the same rule.

## Learner content pages

Each `/learn/<slug>` page keeps the calm reading layout (the Markdown renderer and editor directives are unchanged) with a few context additions:

- **Header context** — the page header shows an estimated read time (about 200 words per minute) and badges for the page's access state: *All levels* for open pages, or the required belt/discipline for each rule. Pages with rules also show a **Who this is for** callout naming the requirements, the "selected students may be granted early access" note, and the learner's current rank.
- **Video** — an optional top video sits in a figure with a caption noting that captions can be turned on in the YouTube player; its iframe title carries the page title.
- **Previous / Next** - a bottom navigation moves between the current page's visible, unlocked content pages in rendered menu order (skipping unlisted pages with **Show in menu** off, and following children promoted out of the home page) so learners can progress without returning to the menu.
- **On this page** — longer articles (at least 4 minutes estimated read and two or more h2/h3 headings) show an in-page table of contents linking to deterministic heading anchors; headings keep their IDs in both the learner view and staff preview.
- **Locked page** — when a page is locked the gate states the required rank and discipline, the learner's current rank, guidance to ask an instructor what they need for the next grading, and quick links to unlocked pages that are available now, plus the link back to learning.

## Searching lessons

The learner sidebar includes a search box linking to `/learn/search?q=...` (also available inside the mobile menu). Search covers only published, visible, unlocked content pages for the active child — title, menu label, summary and body text — and shows matching excerpts with links; locked, hidden and draft pages never appear. A page titled "Search" gets the `search-page` slug because `search` is reserved for this route.
