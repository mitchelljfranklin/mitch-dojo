# Learning Portal Access

Learner accounts give students and guardians a durable sign-in for the learning portal, while keeping staff authentication completely separate.

The learning pages and rank-gated menus are covered in [Learning Content & Menus](./learning-content). This guide covers the accounts, invitations and portal access underneath them.

## Who can sign in

- **Students** with their own email address can hold an account.
- **Guardians** can hold a household account that covers every current and future sibling in that household.
- **Staff accounts are separate.** A learner session never grants access to the staff dashboard.

## Inviting someone

Invites are sent from the student or household record:

1. Open a student (or **Students → Households** for a family).
2. Select **Invite to learning**.
3. The invite goes to the student's email, or the guardian email when one is recorded. For a household it goes to the household contact.
4. The recipient opens the link, sets a password, and lands in the learning portal. The member portal is one click away in the header.

The button only appears with the `learning:invite` permission. If the record has no email address, add one first. Sending a new invite replaces the previous pending link for the same member.

Invites expire after 14 days. A pending invite can be revoked from the student's **Learning portal** card, and the status shows any linked accounts.

## Sign-in options

The learner sign-in page supports all three paths at once:

- **Email and password** — set when the invite is accepted; changed from **Your account**.
- **Single sign-on** — Microsoft, Google, or the school's custom OIDC provider, using the same provider configuration as staff SSO.
- **Email me a sign-in link** — a one-time link valid for 15 minutes.

SSO is invite-only too: an unknown email is never auto-provisioned. Signing in with an IdP only works when the email it reports matches an existing learner account or a pending invite; an identity the IdP explicitly marks as unverified is rejected.

## Disabling or deleting an account

The **Learning portal** card on a student (or household) record lists linked accounts:

- **Disable access** blocks sign-in immediately and can be reversed; the account and its links stay in place.
- **Delete account** permanently removes the account, its student/household links and any outstanding one-time sign-in or reset links, and writes an audit entry. Use it when a learner should be fully cleared rather than paused. A deleted account can be recreated by sending a new invite.

## Member portal

Once signed in, the member portal behaves exactly as before — progress, upcoming classes, invoices, agreements, contact details, and the calendar download. A guardian account can switch between the children in the household with the child selector.

The learning portal adds its own schedule page (`/learn/schedule`) once staff publish a **Schedule page** in Admin → Learning: the active child's weekly timetable, the next two weeks of classes, and an `.ics` download. The timetable follows the student's disciplines and locations, so no separate enrollment is needed.

Invitation links and the existing emailed portal links both continue to work, so a school can introduce accounts gradually.

## Permissions

| Permission | What it allows |
|---|---|
| `learning:view` | View learning pages and preview them (Learning module) |
| `learning:author` | Create and edit draft learning pages |
| `learning:manage` | Publish and manage learning pages |
| `learning:invite` | Send and revoke learner invitations |

Admin has every permission. Trainers get view and author by default; invitations are an admin responsibility unless a custom role is granted `learning:invite` in **Admin → Users & Roles** (for example, a front-desk role).

## SSO callback URLs

If you use SSO for learners, register the **learner** callback URLs in each identity provider as well as the staff ones. See [Sign-in & SSO](../configuration/sso) for the exact URLs and provider setup.

## Security notes

- Learner accounts and staff users are separate tables; a learner can never inherit a staff role.
- Invite, sign-in-link, and password-reset tokens are hashed at rest, single-use, and expire.
- Sign-in, magic-link requests, invites, and password resets are rate-limited.
- Learners can only see students linked to their account (or their household). Every portal read and write re-checks that link.
- Learner sessions and staff sessions use different base paths and cookie names, so one can never be mistaken for the other.
