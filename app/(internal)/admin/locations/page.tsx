import type { Metadata } from "next";
import NextLink from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarClock, ChevronRight, MapPin } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { FlashToast } from "@/components/flash-toast";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listLocationsWithCounts } from "@/lib/db/locations";
import { listCalendarBreaks } from "@/lib/db/location-breaks";
import { filterUpcomingCalendarBreaks } from "@/lib/calendar-breaks";
import { normalizeSearchParams } from "@/lib/query-params";

import { LocationsManager } from "../locations-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.locations");
  return { title: translate("metaTitle") };
}

export default async function AdminLocationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations");
  const translateBreaks = await getTranslations("Admin.breaks.manager");
  const formatter = await getFormatter();
  const [locations, breaks, query] = await Promise.all([
    listLocationsWithCounts(),
    listCalendarBreaks(),
    searchParams.then(normalizeSearchParams),
  ]);
  const upcomingBreaks = filterUpcomingCalendarBreaks(breaks).slice(0, 5);

  const formatDay = (date: Date) =>
    formatter.dateTime(date, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  const locationViews = locations.map((location) => ({
    id: location.id,
    name: location.name,
    address: location.address,
    phone: location.phone,
    email: location.email,
    isActive: location.isActive,
    sortOrder: location.sortOrder,
    studentCount: location._count.studentLocations,
    checkinToken: location.checkinToken,
  }));

  return (
    <div className="flex flex-col gap-6">
      {query.locationError ? (
        <FlashToast variant="error" message={query.locationError} />
      ) : null}
      <PageHeader
        icon={MapPin}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <Button asChild variant="outline">
            <NextLink href="/admin/breaks">
              <CalendarClock aria-hidden="true" className="size-4" />
              {translate("closures.link")}
            </NextLink>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <div className="min-w-0 lg:col-span-2">
          <SettingsSection
            icon={MapPin}
            title={translate("cardTitle")}
            description={translate("cardDescription")}
          >
            <LocationsManager locations={locationViews} />
          </SettingsSection>
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[calc(var(--app-header-height)+1rem)]">
          <SectionCard
            title={translate("closures.title")}
            actions={
              <Button asChild variant="ghost" size="sm">
                <NextLink href="/admin/breaks">
                  {translate("closures.manage")}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                </NextLink>
              </Button>
            }
          >
            {upcomingBreaks.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("closures.empty")}
              </p>
            ) : (
              <ul className="divide-border/60 divide-y">
                {upcomingBreaks.map((entry) => (
                  <li key={entry.id}>
                    <NextLink
                      href="/admin/breaks"
                      className="focus-visible:ring-ring/50 flex items-start justify-between gap-2 rounded-md py-2.5 outline-none first:pt-0 last:pb-0 focus-visible:ring-2"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium" dir="auto">
                          {entry.name}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {entry.locationName ??
                            translate("closures.allLocations")}
                          {" · "}
                          {entry.startDate.getTime() === entry.endDate.getTime()
                            ? formatDay(entry.startDate)
                            : `${formatDay(entry.startDate)} – ${formatDay(entry.endDate)}`}
                        </span>
                        {entry.cancelledSessionCount > 0 ? (
                          <span className="text-muted-foreground block text-xs">
                            {translateBreaks("cancelledSessions", {
                              count: entry.cancelledSessionCount,
                            })}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="text-muted-foreground mt-0.5 size-4 shrink-0 rtl:rotate-180"
                      />
                    </NextLink>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
