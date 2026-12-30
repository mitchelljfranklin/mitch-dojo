# Learning

The Learning module is the school's private learning portal: curriculum pages, rank-gated material, and the class schedule. Everything sits behind a member sign-in - there are no public learning pages and no search-engine indexing.

## Member accounts

Accounts are invite-only. Staff invite a student or a household from the record; the student or guardian sets a password, continues with SSO, or signs in later with an emailed one-time link.

- A student account is linked to that student.
- A household account is linked to the household and can switch between its children.
- Staff accounts are separate; learner sessions cannot reach the staff dashboard.

Invite expiry is 14 days and sign-in links are valid for 15 minutes. Pending invites can be revoked from the student's **Member portal accounts** card or from **Admin → Learning → Learners**, which lists active/trial students with their linked accounts, disabled state and pending invites, with search and access-state filters.

## Content and menus

Pages, group headings, ordering, draft/publish and rank rules are managed in **Admin → Learning**. The page tree is the learner menu; the full authoring guide is [Learning Content & Menus](../user-guides/learning-content).

The top of **Admin → Learning** shows a **Get started** checklist until the core setup is complete: publish a page, set a home page, optionally add a schedule page, link a student's disciplines and locations, configure email, and invite the first member. Each step links to the relevant page; items the current user cannot manage are hidden. The checklist disappears once the required steps are done.

- A page can require one or more `(discipline, minimum rank)` pairs. Any passing rule grants access.
- A learner who trains the discipline but is below the rank sees a locked menu link and a gate; a learner who trains none of the listed disciplines does not see the page at all.
- **Specific students** can be granted any page directly, ahead of their rank (useful for briefing selected students about upcoming gradings). Rank and parent-page rules still apply to everyone else.
- Images are stored privately and served through an authenticated route.
- Two learners in one guardian account can have different menus; the active child controls the page tree.
- The staff **Preview** renders the learner chrome with the selected student's real menu; menu links are inert there so staff cannot navigate out of admin into the learner sign-in. Preview shows the last saved version, so unsaved editor changes show a reminder to save first.
- **Version history** records every saved edit (create and update) with title, editor and timestamp; staff with edit rights can restore an earlier snapshot, which is validated and recorded as a new version rather than erasing history.
- Learners get in-sidebar **search** across their visible unlocked content (`/learn/search`), a per-child **Continue** resume marker based on the last viewed lesson, and an in-page table of contents on longer articles.

## Schedule

Add one **Schedule page** in **Admin → Learning** to give learners a `/learn/schedule` page with their weekly timetable, the next two weeks of classes, and an `.ics` download. The timetable is derived from the learner's disciplines and locations — there is no per-course enrollment yet — so keeping those links current on the student record keeps the schedule correct. The page is private, honours draft/publish and rank rules like any other page, and is never included in the public site or search indexes.

## Video

Content pages can embed one **unlisted YouTube** video above the body (the privacy-enhanced `youtube-nocookie.com` host is used). Paste a YouTube link on its own line in the body to place additional videos exactly where they belong. Self-hosted video is deliberately unsupported. Unlisted videos are private only by link, so keep confidential material out of them.

## Health and media

Admin → Learning shows structural warnings for the tree (draft parents, empty groups, over-deep nesting, duplicate schedule pages, a missing home page, broken rules, and a published schedule page with no active/trial student having both a discipline and location linked). Each warning carries plain-language guidance and a targeted **Fix** link for authors where a direct fix exists: an empty group opens the new-page form with that group preselected as parent, a missing home page points to the page tree with Set home guidance, duplicate schedule pages list every offending page, page-level issues open the relevant page (or its rules section), and a schedule page with no linked students opens Students when the user has student edit access (otherwise only the guidance and page link are shown). The page tree starts collapsed with expand/collapse chevrons per parent row, **Expand all** / **Collapse all** controls, and browser-remembered expansion state. Rows show a student-grant count badge when specific-student grants exist and explicit **Edit** (or **View** without edit rights) and **Preview** links; the Preview link opens the learner preview for that page. The page editor can remove uploaded images that the saved body no longer references, and page deletion removes its images automatically. The editor toolbar also adds **center block** and **text color** directives (hex colours only) for occasional layout emphasis.

## Permissions

| Permission | Purpose |
|---|---|
| `learning:view` | View learning pages, **Preview as learner**, and **Version history**; with `students:view`, open the **Learners** tab, see setup steps that need student access, and see student emails in the grant picker. Admin → Learning is hidden while learning content is disabled on the General page |
| `learning:author` | Create and edit drafts and restore earlier versions of drafts; cannot publish |
| `learning:manage` | Publish, reorder, and delete pages, restore versions of published pages, set the home page, edit published pages, and disable, re-enable or delete member accounts (the Learners tab also needs `learning:view` and `students:view` to open) |
| `learning:invite` | Send, copy and revoke member portal invitations (requires `students:view` to list recipients and open the invite sheet) |

Trainers receive view and author by default. Admin has all permissions; custom roles can be granted any subset of the acting user's permissions (for example, `learning:invite` + `students:view` to a front-desk role).

## SSO

Member portal SSO reuses the providers configured under **Admin → Sign-in & SSO**. The IdP applications need the member callback URLs in addition to the staff ones:

- `https://your-dojo.example.com/api/learner-auth/callback/microsoft-entra-id`
- `https://your-dojo.example.com/api/learner-auth/callback/google`
- `https://your-dojo.example.com/api/learner-auth/callback/oidc`

Unknown emails are not auto-provisioned. The email reported by the IdP must match an existing member account or a pending invite, and the IdP must provide a verified-email signal (`email_verified: true` for Google/OIDC, or the optional Entra ID `xms_edov: true` claim) for any unlinked identity; missing or false claims are rejected.

## Session model

Member accounts authenticate through their own Auth.js instance at `/api/learner-auth` with their own cookie names. The member portal (`/portal`) accepts either a member session or the legacy emailed portal token, so existing links keep working while accounts are introduced. Member portal accounts can sign in independently of the curriculum at `/portal/sign-in` using the same email/password or SSO credentials; the learning curriculum can be switched off under **Admin → General → Learning content** without disabling member portal access, accounts, invitations, magic links or sign-in.

## Email

Invite, sign-in-link and password-reset emails use the school's default language and branding, and are recorded in the email log. With SMTP configured, invitations are emailed; if SMTP is missing or sending fails, the invite is created and its one-time link is shown for staff to copy and share directly.
