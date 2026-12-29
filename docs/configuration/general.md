# General

Organization identity — the name everything else picks up.

## Settings

| Setting | Default | Notes |
|---|---|---|
| **Organization name** | "My Dojo" | Used across the UI, public pages, portal, check-in screens, and as the `{{appName}}` token in every email template |
| **Support email** | empty | Stored as the school's contact address; it is not injected into public pages or email templates automatically |
| **Default language** | English | Language used across the app and public pages unless someone picks another with the language selector. Ships with English, Spanish, Portuguese, French, German, Italian, Japanese, Korean, Chinese, Arabic, Hindi, and Russian |
| **Default country** | none | Preselects the country on the student form's address section (ISO 3166 code) |
| **Enable learning content** | on | Optional curriculum portal. When off, Admin → Learning and the learner curriculum (`/learn` lessons, schedule, search) are hidden and blocked server-side; member portal accounts, invitations, magic links and password/SSO sign-in keep working. Existing pages and settings are preserved and reappear when re-enabled |

## Live booking preview and save state

The General page is a two-column workspace: the organization settings and **Public booking page** copy sit beside a **Booking preview** rail that updates live as you edit the school name, **Booking headline** (up to 120 characters), and **Supporting copy** (up to 300 characters). The booking copy is backed by the same appearance settings as [Appearance](./appearance); saving here updates those settings and records an appearance audit entry without touching logos, colours, or layout. The form tracks dirty state — an **Unsaved changes** badge appears in the section header and a sticky bar at the bottom of the page shows **Reset** (restore the saved values) and **Save**. Inline help text and placeholders show examples for the organization name, support email, and booking copy limits. Quick links on the rail jump to Appearance (when you have `settings:manage`) and Locations (when you have `locations:edit`).

## Why the org name matters

Change the organization name here and it propagates everywhere: sidebar, browser titles, the [booking page](../user-guides/trials), the [member portal](../user-guides/member-portal), check-in screens, PDFs, and every email via the `{{appName}}` token. One place, no hunting.

### Learning content switch

**Enable learning content** (on by default) lives on the General page so the school can turn the curriculum side off without touching member portal accounts. Switching it off hides **Admin → Learning** from the sidebar/directory, returns 404 for `/admin/learning/*` routes (including previews) and the learning API endpoints (`/api/learning/uploads`, `/api/learning/assets/*`, `/api/learn/calendar`), refuses page-management actions with a learning-disabled error, hides the **Learning portal** link in the learner header, and redirects `/learn` content routes to `/portal`. The member portal stays fully available: accounts can sign in at the standalone `/portal/sign-in` page with the same email and password (or SSO), emailed magic links continue to work, and account invitations/management remain available from student and household records. Turning it back on restores the curriculum and all saved content. The change is audited on the `organization` setting entry.

For logos, colours, and layout, continue to [Appearance & branding](./appearance). Booking-page copy can be edited on either General or Appearance; both write the same appearance settings. The email From name/address is separate — set it under [Email](./email).

## Default language

The **Default language** is what staff and visitors see until they choose another one. On the public [booking page](../user-guides/trials), the language selector overrides it for that visitor and the choice is remembered in a cookie. Setting it to Español makes the booking page open in Spanish for everyone who has not switched back to English; the same applies to every other shipped language.

Automated emails use the school default, since recipients do not have their own language setting. Generated PDFs (invoices, report cards, attendance sheets, printable agreements) follow the viewer’s selected language, falling back to the school default. PDFs bundle Noto Sans families covering Latin/Cyrillic, Arabic, Devanagari, and Japanese/Korean/Simplified Chinese; Arabic/Hindi shaping and Arabic RTL pagination are best-effort. Email shells, test messages, and PDF labels are translated; the subject/body copy you write under [Templates](./templates) stays exactly as authored.

The app currently ships with twelve languages: English, Spanish, Portuguese, French, German, Italian, Japanese, Korean, Chinese, Arabic, Hindi, and Russian. The ten languages added after English/Spanish are **initial machine-assisted translations** — native review is recommended for customer-facing copy. Adding another language is a code change (a new message catalog, locale entry, and loader) — see [Adding a Language](../advanced/adding-a-language), not a settings toggle.

::: note There is no in-app time zone setting
The dojo's time zone comes from the deployment container's `TZ` environment variable (the compose files default to `Australia/Brisbane`). Check-in, reminders, and analytics all key off the server's local day — see the [deployment time zone note](../deployment/docker#time-zone).
:::

Requires `settings:manage`. Changes are audited.
