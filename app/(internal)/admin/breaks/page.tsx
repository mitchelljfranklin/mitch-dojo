import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { CalendarClock } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { InfoCallout } from "@/components/info-callout";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listCalendarBreaks } from "@/lib/db/location-breaks";
import { listAssignableLocations } from "@/lib/db/locations";

import {
  CalendarBreaksManager,
  type CalendarBreakView,
} from "./breaks-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.breaks");
  return { title: translate("metaTitle") };
}

function utcMidnight(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export default async function AdminBreaksPage() {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.breaks");
  const formatter = await getFormatter();
  const [breaks, locations] = await Promise.all([
    listCalendarBreaks(),
    listAssignableLocations(),
  ]);

  const formatDay = (date: Date) =>
    formatter.dateTime(date, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  const toView = (entry: (typeof breaks)[number]): CalendarBreakView => ({
    id: entry.id,
    name: entry.name,
    locationId: entry.locationId,
    locationName: entry.locationName,
    dateRange:
      entry.startDate.getTime() === entry.endDate.getTime()
        ? formatDay(entry.startDate)
        : `${formatDay(entry.startDate)} – ${formatDay(entry.endDate)}`,
    startDate: entry.startDate.toISOString().slice(0, 10),
    endDate: entry.endDate.toISOString().slice(0, 10),
    notes: entry.notes,
    cancelledSessionCount: entry.cancelledSessionCount,
  });

  const today = utcMidnight(new Date());
  // Stored break dates are already UTC midnights (see utcDate in the data
  // layer). Compare them directly — re-deriving a UTC midnight from the local
  // calendar date of a stored value shifts the day backwards in zones behind
  // UTC, marking a break that ends today as past.
  const upcoming = breaks
    .filter((entry) => entry.endDate.getTime() >= today)
    .map(toView);
  const past = breaks
    .filter((entry) => entry.endDate.getTime() < today)
    .reverse()
    .map(toView);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={CalendarClock}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <InfoCallout tone="neutral" title={translate("howItWorks.title")}>
        {translate("howItWorks.body")}
      </InfoCallout>

      <SettingsSection
        icon={CalendarClock}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <CalendarBreaksManager
          upcoming={upcoming}
          past={past}
          locations={locations.map((location) => ({
            id: location.id,
            name: location.name,
          }))}
        />
      </SettingsSection>
    </div>
  );
}
