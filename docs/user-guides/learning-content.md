# Learning Content & Menus

Staff build the learning portal from **Admin → Learning**. The page tree is the menu: groups, pages, ordering, and rank rules are all edited in one place.

## Building the tree

- **Page** — a real content page at `/learn/<slug>`.
- **Group heading** — a dropdown label with no page of its own (for example "Your Journey" or "Curriculum").
- Pages can contain other pages. The tree supports three levels.
- Use **Order** or the **Up / Down** controls to arrange siblings.
- **Show in menu** off keeps a page reachable by link without listing it.
- The school's **Home page** is set from a published page ("Set as home"); it becomes `/learn` for learners.

## Drafts, authors and publishing

- Every new page starts as a **Draft**.
- `learning:author` (Trainers by default) can create and edit draft pages.
- `learning:manage` (Admin, or a custom role) publishes, unpublishes, reorders, deletes, and can edit published pages.
- A published page cannot sit under a draft parent; publish the parent first.
- URLs are stable when a page moves. Slugs are generated from the title on creation and can be edited.

## Rank rules

A page can list one or more **discipline + minimum rank** rules:

- No rules — every signed-in learner can open the page.
- One passing rule is enough (any-of).
- If the learner trains a listed discipline but is below the rank, the menu shows the page **locked** with "Available at Red Belt"; the page itself refuses to show its body and shows a gate instead.
- If the learner trains none of the listed disciplines, the page is **hidden** from the menu and a direct URL returns 404.
- Rules on a parent apply to its children; a locked parent locks the subtree.
- A learner with no belt yet in an enrolled discipline is treated as below any minimum.

## Preview

**Preview** on the editor opens the page as a selected active student and shows whether it is visible, locked, or hidden. Drafts render with a draft badge.

## Images

Images uploaded in the editor are stored privately and served through an authenticated route. They only load for staff previewing the page or for a learner whose linked student can view the page. Copying an image URL does not make it public.

## Permissions

| Permission | What it allows |
|---|---|
| `learning:view` | Open Admin → Learning and preview pages |
| `learning:author` | Create and edit drafts |
| `learning:manage` | Publish, reorder, delete, set the home page, edit published pages |

## Home and empty states

If no home page is set, `/learn` uses the first visible published page. If nothing is published yet, learners see a friendly "no learning content" message.
