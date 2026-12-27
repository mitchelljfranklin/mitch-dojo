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

Cards for active sites include the check-in tools inline: the `/checkin/<token>` path, **Copy** for the full check-in URL, **Print QR** (opens a clean printable QR sheet at `/print/checkin/<locationId>`), and **Regenerate QR** with a confirmation because it invalidates previously printed codes. **Edit location** opens the sheet for contact details, sort order, active state and deletion. Inactive sites stay visible in a muted card with a one-click **Reactivate** action (audited like an edit); they never silently disappear. The **Breaks & closures** header link jumps to calendar breaks, and the **Upcoming closures** side card lists upcoming school-wide and location-specific breaks from the calendar.

## Calendar breaks

Holiday closures and one-off shutdowns are managed under **Admin → Calendar breaks** — per location, or school-wide for a full break. See [Classes & Schedule → Calendar breaks](./classes#calendar-breaks).

## Deleting vs deactivating

A location with assigned students **cannot be hard-deleted** — deactivate it instead. This keeps attendance and belt history intact. Hard delete is only possible for unreferenced locations.

::: warning Don't create scratch locations
Courses, sessions, and students all reference locations. Prefer deactivating over deleting — and avoid creating throwaway sites for one-off events.
:::

## Public check-in per location

Each location gets its own QR check-in page - see [Attendance & Check-in](./attendance). Regenerating the QR asks for confirmation because it invalidates previously printed codes; the image updates once the new token is saved.
