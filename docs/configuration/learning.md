# Learning

The Learning module is the school's private learning portal: curriculum pages, rank-gated material, and the class schedule. Everything sits behind a learner sign-in — there are no public learning pages and no search-engine indexing.

## Learner accounts

Accounts are invite-only. Staff invite a student or a household from the record; the student or guardian sets a password, continues with SSO, or signs in later with an emailed one-time link.

- A student account is linked to that student.
- A household account is linked to the household and can switch between its children.
- Staff accounts are separate; learner sessions cannot reach the staff dashboard.

Invite expiry is 14 days and sign-in links are valid for 15 minutes. Pending invites can be revoked from the student's **Learning portal** card.

## Content and menus

Pages, group headings, ordering, draft/publish and rank rules are managed in **Admin → Learning**. The page tree is the learner menu; the full authoring guide is [Learning Content & Menus](../user-guides/learning-content).

- A page can require one or more `(discipline, minimum rank)` pairs. Any passing rule grants access.
- A learner who trains the discipline but is below the rank sees a locked menu link and a gate; a learner who trains none of the listed disciplines does not see the page at all.
- **Specific students** can be granted any page directly, ahead of their rank (useful for briefing selected students about upcoming gradings). Rank and parent-page rules still apply to everyone else.
- Images are stored privately and served through an authenticated route.
- Two learners in one guardian account can have different menus; the active child controls the page tree.
- The staff **Preview** renders the learner chrome with the selected student's real menu; menu links are inert there so staff cannot navigate out of admin into the learner sign-in.

## Schedule

Add one **Schedule page** in **Admin → Learning** to give learners a `/learn/schedule` page with their weekly timetable, the next two weeks of classes, and an `.ics` download. The timetable is derived from the learner's disciplines and locations — there is no per-course enrollment yet — so keeping those links current on the student record keeps the schedule correct. The page is private, honours draft/publish and rank rules like any other page, and is never included in the public site or search indexes.

## Video

Content pages can embed one **unlisted YouTube** video above the body (the privacy-enhanced `youtube-nocookie.com` host is used). Paste a YouTube link on its own line in the body to place additional videos exactly where they belong. Self-hosted video is deliberately unsupported. Unlisted videos are private only by link, so keep confidential material out of them.

## Health and media

Admin → Learning shows structural warnings for the tree (draft parents, empty groups, over-deep nesting, duplicate schedule pages, a missing home page, broken rules). Each warning carries plain-language guidance and a targeted **Fix** link for authors: an empty group opens the new-page form with that group preselected as parent, a missing home page points to the page tree with Set home guidance, duplicate schedule pages list every offending page, and page-level issues open the relevant page (or its rules section). Page tree rows show a student-grant count badge when specific-student grants exist and a **Preview** link that opens the learner preview for that page. The page editor can remove uploaded images that the saved body no longer references, and page deletion removes its images automatically. The editor toolbar also adds **center block** and **text color** directives (hex colours only) for occasional layout emphasis.

## Permissions

| Permission | Purpose |
|---|---|
| `learning:view` | View learning pages and use **Preview as learner** |
| `learning:author` | Create and edit drafts; cannot publish |
| `learning:manage` | Publish, reorder, and delete pages |
| `learning:invite` | Send and revoke learner invites |

Trainers receive view and author by default. Admin has all permissions; custom roles can grant any subset (for example, `learning:invite` to a front-desk role).

## SSO

Learner SSO reuses the providers configured under **Admin → Sign-in & SSO**. The IdP applications need the learner callback URLs in addition to the staff ones:

- `https://your-dojo.example.com/api/learner-auth/callback/microsoft-entra-id`
- `https://your-dojo.example.com/api/learner-auth/callback/google`
- `https://your-dojo.example.com/api/learner-auth/callback/oidc`

Unknown emails are not auto-provisioned. The email reported by the IdP must match an existing learner account or a pending invite; an identity the IdP explicitly marks as unverified is rejected.

## Session model

The learner portal has its own Auth.js instance at `/api/learner-auth` with its own cookie names. The member portal (`/portal`) accepts either a learner session or the legacy emailed portal token, so existing links keep working while accounts are introduced.

## Email

Invite, sign-in-link and password-reset emails use the school's default language and branding, and are recorded in the email log. SMTP must be configured before invitations can be sent.
