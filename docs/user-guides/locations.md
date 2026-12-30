# Locations

Locations are your dojo sites — the physical places you run classes. The tenant is the **school**; each `Location` is one site (e.g. "Northside Dojo", "Riverside Community Hall").

## Multi-location model

- Students train at one or more locations, with exactly one **primary (home) dojo** used for reporting and belt eligibility.
- Every class belongs to exactly one location.
- Locations are **organisational, not an access boundary** — all staff see all locations, and views filter by them. Per-location access isolation is deliberately out of scope.
- Revenue can be tracked per location when invoices are tagged.

## Managing locations

Manage sites under **Admin → Locations** (requires `locations:edit`). Each location appears as a compact card showing its **Active/Inactive** state, address, phone/email, and student count.

1. Click **New location**.
2. Give it a name (and address details if you like).
3. Assign students from their records.

Cards for active sites show the check-in state inline: before a token exists they show a neutral generator prompt and **Generate QR token** (an explicit, audited action), and once generated they show the `/checkin/<token>` path, **Copy** for the full check-in URL, **Print QR** (opens a clean printable QR sheet at `/print/checkin/<locationId>`), and **Regenerate QR** with a confirmation because it invalidates previously printed codes. Opening the print sheet or loading the QR image never creates a token silently. **Edit location** opens the sheet for contact details, sort order, active state, check-in tools and deletion. Inactive sites stay visible in a muted card with a one-click **Reactivate** action (audited like an edit); check-in links and QR sheets are disabled while a location is inactive, and the public check-in page rejects that location's token until it is reactivated. They never silently disappear. The **Breaks & closures** header link jumps to calendar breaks, and the **Upcoming closures** side card lists upcoming school-wide and location-specific breaks from the calendar.

## Calendar breaks

Holiday closures and one-off shutdowns are managed under **Admin → Calendar breaks** — per location, or school-wide for a full break. See [Classes & Schedule → Calendar breaks](./classes#calendar-breaks).

## Deleting vs deactivating

A location with assigned students **cannot be hard-deleted** — deactivate it instead. Locations with courses, recorded class sessions, or location-specific calendar breaks are also protected from deletion and show a message naming the blocking records and advising deactivation. This keeps attendance, lessons, closures, and belt history intact. Hard delete is only possible for unreferenced locations.

::: warning Don't create scratch locations
Courses, sessions, and students all reference locations. Prefer deactivating over deleting — and avoid creating throwaway sites for one-off events.
:::

## Public check-in per location

Each active location gets its own QR check-in page - see [Attendance & Check-in](./attendance). Generating a token is explicit and audited (and only available for active locations); regenerating the QR asks for confirmation because it invalidates previously printed codes; the image updates once the new token is saved. Deactivating a location immediately rejects its check-in token.
