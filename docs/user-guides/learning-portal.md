# Learning Portal Access

Member accounts give students and guardians a durable sign-in for the learning portal and member portal, while keeping staff authentication completely separate.

The learning pages and rank-gated menus are covered in [Learning Content & Menus](./learning-content). This guide covers the accounts, invitations and portal access underneath them.

## Who can sign in

- **Students** with their own email address can hold an account.
- **Guardians** can hold a household account that covers every current and future sibling in that household.
- **Staff accounts are separate.** A learner session never grants access to the staff dashboard.

## Inviting someone

Invites are sent from the student or household record or from **Admin → Learning → Learners**:

1. Open a student (or **Students → Households** for a family), or find them on the **Learners** tab.
2. Select **Invite to portal**. The sheet shows the scope (student or household) and the recipient choices from the record — for a student, the guardian email and/or the student's own email when present; for a household, the household contact and member emails.
3. Choose the recipient and select **Invite to portal** to send the email, or **Create invite link** when SMTP is not configured. If email delivery fails, the invite is still created and the sheet shows the one-time link to copy and share instead.
4. The recipient opens the link, sets a password, and lands in the learning portal (or the member portal when learning content is disabled). The member portal is one click away in the header.

The button only appears with the `learning:invite` permission (and recipient details require `students:view`). If the record has no email address, add one first. Sending a new invite replaces any previous pending invite for the same student or household scope, even if the chosen recipient email changed.

Invites expire after 14 days. A pending invite can be revoked from the student's **Member portal accounts** card or from **Admin → Learning → Learners**, and the status shows any linked accounts.

## Sign-in options

Member accounts can also sign in from the standalone member portal sign-in page (`/portal/sign-in`) with the same email/password or SSO credentials; this page stays available when learning content is switched off, and the member portal links to it when a member is signed out. Emailed magic links (`/portal/welcome` for portal links or `/learn/auth/magic` for account links) continue to work regardless of the learning-content switch.

The learner sign-in page (`/learn/login`) shares the centered `LearnAuthCard` shell with invite acceptance, password reset and magic-link sign-in. Its copy points learners to "Use the email address your dojo invited. Staff accounts sign in at the main login." and notes that new members open the invite link from their dojo email to create a password.

A mode switch chooses between the password form (the default) and **Email me a sign-in link instead**:

- **Password** — email and password set when the invite is accepted; changed from **Your account**. **Forgot password?** leads to the reset flow.
- **Email me a sign-in link** — explains that no password is needed, that a single-use link is emailed to the invited address, that it expires in 15 minutes, and to check the spam/junk folder if it doesn't arrive. The form only validates the email address (no password error).
- **Single sign-on** — Microsoft, Google, or the school's custom OIDC provider, using the same provider configuration as staff SSO.

The invite acceptance, forgot-password, reset-password and magic-link pages use the same constrained card and consistent success/error callouts. Accepting an invite creates the learner account, marks the invite used and links the invited student/household in one transaction, so a used, expired or revoked invite never leaves an orphan account behind.

SSO is invite-only too: an unknown email is never auto-provisioned. Signing in with an IdP only works when the email it reports matches an existing member account or a pending invite; an identity the IdP explicitly marks as unverified is rejected.

### Your account

The learner **Your account** page (`/learn/account`) uses the shared learner header and a wider `max-w-4xl` two-column layout. It shows:

- **Profile** — email, name, **Password** state (*Password set* or *Sign-in link only*), and **Last sign-in** (recorded when the account signs in; shows "Not recorded yet" for new accounts).
- **Linked members** — the students the account or its household can open, each tagged *Student* or *Guardian* (household-linked students are tagged *Guardian*), with a line naming the linked household(s).
- **Password** - set a password or change it (current password required only when one is already set; 12+ characters). Changing or resetting a password signs out existing learner sessions, including the current one, and returns to the sign-in page with a confirmation message.

The shared `LearnerHeader` runs across the Learning portal (`/learn`, `max-w-6xl` constrained with sidebar), Member portal (`/portal`, `max-w-5xl`) and Your account (`/learn/account`, `max-w-4xl`). It carries the brand, language switcher, **Learning portal** (hidden while learning content is disabled), **Member portal** and **Your account** links (the current surface is marked active), plus **Sign out** when signed in. The account page keeps the standard page header inside this layout rather than the single-column `LearnAuthCard` because it carries two columns; it exposes no staff settings or admin links.

## Disabling or deleting an account

The **Member portal accounts** card on a student (or household) record lists linked accounts:

- **Disable access** blocks sign-in immediately, invalidates existing learner sessions, and revokes linked legacy portal-link tokens; it can be reversed, and the account and its links stay in place.
- **Delete account** permanently removes the account, its student/household links, outstanding one-time sign-in/reset links, and linked legacy portal-link tokens, and writes an audit entry. Use it when a learner should be fully cleared rather than paused. A deleted account can be recreated by sending a new invite.

## Reviewing learner access

**Admin → Learning** has two tabs: **Pages** (content and menus) and **Learners**. The **Learners** tab requires `learning:view` and `students:view`; it lists active and trial students with their household, contact emails, linked member accounts (direct or household), disabled state and any pending invite expiry. Search by student, household or email, and filter by access state (**Account linked**, **Invite pending**, **No account or invite**, **Disabled account**). Actions are permission-gated: `learning:invite` can invite/revoke, while `learning:manage` can disable, re-enable and delete accounts. Use the **No account or invite** filter to find students still to onboard; sending an invite leaves the sheet open with the copyable link until closed, then the refreshed list updates.

## Member portal

Once signed in, the member portal uses six URL-backed tabs (**Overview**, **Classes**, **Progress**, **Billing**, **Documents**, **Details**) covering progress, upcoming classes and the calendar download, invoices, agreements and contact details; legacy section anchors redirect to the matching tab. A guardian account can switch between the children in the household with the child selector, keeping the current tab.

The learning portal adds its own schedule page (`/learn/schedule`) once staff publish a **Schedule page** in Admin → Learning: the active child's weekly timetable, the next two weeks of classes, and an `.ics` download. The timetable follows the student's disciplines and locations, so no separate enrollment is needed.

Invitation links and the existing emailed portal links both continue to work, so a school can introduce accounts gradually. Turning off **Enable learning content** in [Admin → General](../configuration/general) hides and blocks the curriculum surfaces (Admin → Learning and `/learn` lessons/schedule/search) while keeping member portal sign-in, accounts, invitations and magic links working.

## Permissions

| Permission | What it allows |
|---|---|
| `learning:view` | View learning pages, previews and version history; with `students:view`, open the Learners tab and see student emails in the grant picker |
| `learning:author` | Create and edit draft learning pages and restore draft versions |
| `learning:manage` | Publish/delete learning pages, restore published versions, disable/delete member accounts |
| `learning:invite` | Send, copy and revoke member portal invitations (recipient data also requires `students:view`) |

Admin has every permission. Trainers get view and author by default; invitations are an admin responsibility unless a custom role is granted `learning:invite` in **Admin → Users & Roles** (for example, a front-desk role).

## SSO callback URLs

If you use SSO for member accounts, register the **member portal** callback URLs in each identity provider as well as the staff ones. See [Sign-in & SSO](../configuration/sso) for the exact URLs and provider setup.

## Security notes

- Member accounts and staff users are separate tables; a member can never inherit a staff role.
- Invite, sign-in-link, and password-reset tokens are hashed at rest, single-use, and expire.
- Sign-in, magic-link requests, invites, and password resets are rate-limited.
- Learners can only see students linked to their account (or their household). Every portal read and write re-checks that link.
- Learner sessions and staff sessions use different base paths and cookie names, so one can never be mistaken for the other.
