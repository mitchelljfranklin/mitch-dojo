# Member Portal

A self-service portal where students and parents check their own progress. They can sign in with a member account or an emailed portal link, sign agreements, download documents, and keep their contact details current.

## How access works

### Member accounts (recommended)

Staff invite a student or household to the portal (requires `learning:invite`); the member sets a password or continues with SSO, and can request an emailed one-time sign-in link later. Accounts stay signed in between visits. Members can sign in from the standalone `/portal/sign-in` page with their email and password (or SSO), whether or not learning content is enabled; the member portal remains available when learning content is switched off. See [Learning Portal Access](./learning-portal) for the full invite and sign-in flow and [General settings](../configuration/general) for the learning-content switch.

### Emailed portal links

1. Staff open a student's record and send a **portal link** (requires `students:edit`).
2. The student receives an email (to their address, falling back to the guardian) with a personal link.
3. The link opens `/portal`. Tokens are **hashed in the database** and expire after **30 days**.
4. Ask for a new link any time — staff can send a fresh one; expired tokens are pruned automatically by the scheduler.

A **household** can also be sent one link (Students → Households → *Email portal link*): it shows **every child** in the family, with a switcher between them. Both paths produce the same portal and the same child switcher.

::: warning Links are secrets
Anyone with the link can see that student's data. Tokens are scoped to one student (or a household's children), expire after 30 days, and are stored hashed so they can't be recovered from a database dump — only re-issued.
:::

## What students see

The portal opens on what matters first — what's next, what needs signing, and what is owed — before any history. It uses the shared learner header (brand, language switcher, Learning portal / Member portal / Your account links with the active surface marked, and Sign out when signed in; token-only links omit Your account, and the Learning portal link is hidden while learning content is disabled). The member content caps at `max-w-5xl`. On phones the cards stack cleanly and the tab bar scrolls horizontally; for a guardian household the child switcher sits at the top and the portal remembers the child you last viewed (a `?child=` link always takes precedence).

The portal is split into six URL-backed tabs (`/portal?tab=...`, default **Overview**) so each view stays focused. The tab bar is server-rendered links (it works without JavaScript), preserves the selected child (`?child=`) when switching tabs, and shows count/attention badges where useful. Legacy section anchors such as `#documents`, `#account`, `#details` and `#attendance` redirect to the matching tab once the page loads.

| Tab | Contents |
|---|---|
| **Overview** | The landing view: the next class, **Needs attention** (agreements awaiting a signature, any outstanding balance with overdue invoice count, missing contact details - guardian email/phone count for guardian-only minors; each row jumps to its tab), the simplified Progress card, and an Account summary linking to Billing |
| **Classes** | The member's next scheduled class (date, time, location, coach) per child with the **Add classes to calendar** `.ics` download for all upcoming classes, plus the remaining sessions in the next two weeks |
| **Progress** | Current belt per discipline with the next belt and a **Next grading** badge only when a real open grading event exists for the member's disciplines, plus recent attendance. Required-training progress and eligibility are intentionally not shown - they are staff-side guidance and do not imply grading readiness; the total classes trained is still shown |
| **Billing** | Their invoices, balance and invoice PDF downloads |
| **Documents** | Outstanding agreements under **Action needed**, then signed current documents ([Compliance](./compliance)) — see below |
| **Details** | Update their own contact details and email preferences (see below) beside the read-only **Your record** card |

The portal lets the member edit only their **own contact details** — email, phone, address, emergency contact, and guardian details — plus their **email preference**. Identity fields (name, date of birth, status, photo, medical) and everything else (progress, invoices) stay staff-managed and appear in a read-only **Your record** card beside the contact form (name, status, disciplines, primary dojo, with a note to contact the dojo for changes). **Emergency contact details stay member-editable** by decision: the member (or guardian) is best placed to keep them current, they are already shown in the portal, and staff can still correct them on the student record. Contact edits and preference changes are **audit-logged** and rate-limited; portal access (account or link) is re-checked server-side on every write.

Saving contact details or email preferences shows a confirmation toast (or an inline validation error) and refreshes the saved values in the form; **Reset changes** restores the form to the last saved values. The country field is stored as an ISO 3166-1 alpha-2 code, shows the matching country name under the field (for example "Stored as ISO code AU (Australia)"), and accepts a new two-letter code. Invoice rows show the invoice number and total, **Issued … · due …** dates, a semantic status badge (Open, Overdue, Paid, or Void), any remaining balance after a partial payment, and the PDF download. Members can also **download PDFs** of their own invoices and agreements from the portal. Downloads are access-authorized: an account or link can only fetch documents belonging to a student it grants. A signed agreement downloads as the signed copy — the exact version the member signed, with their name and signing date — not a blank fresh form.

## Agreements and signing

Documents that still need a signature (new or updated) appear first under **Action needed**, each showing its current version and whether it is unsigned or needs re-signing. When a document moved to a newer version, the card explains which version the member signed and which version is current, and that the latest signature replaces the previous one on record (the portal keeps one signature row per member and document; earlier signed copies are not retained as separate history).

**Sign now** opens a focused signing sheet with the full current document text, its version, the typed-name field and the confirmation checkbox. The signature is pinned to the version the member reviewed: if staff publish a new version while the sheet is open, the signature is refused with a "document changed" message and the member reviews the new version instead. A signature records the version text shown and the typed name; staff can still record a paper signature from the compliance screen. The confirmation checkbox is the accessible attestation gate (there is no scroll-to-end requirement).

Signed current documents are listed separately under **Signed current** with their signed version, date, signer name and a PDF download. Every card also links to its PDF: an unsigned document downloads the current version, a signed current document downloads the exact signed version, and a document awaiting re-sign offers the previously signed copy.

## Email preferences

Members can tick **Pause non-essential emails** to opt out of class reminders, birthday emails, trial follow-ups, and agreement reminders. **Payment reminders and account emails are always sent** (they're transactional), and staff-side notifications (e.g. new-booking alerts) are unaffected.

## Language

The portal follows the school's **Default language** ([Admin → General](../configuration/general)) and includes a language selector in the header. A member's choice is remembered in a cookie and overrides the school default. Twelve languages ship today: English, Spanish, Portuguese, French, German, Italian, Japanese, Korean, Chinese, Arabic, Hindi, and Russian.

## White-label branding

The portal, the [booking page](./trials), and check-in screens all share your branding from [Admin → Appearance](../configuration/appearance) — logo, colours, organization name, and booking copy. The same identity flows into emails and PDFs.

## Templates

The portal-link email is a built-in system email with `{{studentName}}`, `{{portalUrl}}`, and `{{expiryDays}}` tokens; it is not editable from Admin → Templates. Retry a failed portal-link send from the [Email Log](../configuration/email-log); the retry issues a **fresh** link (old tokens stay valid until expiry).
