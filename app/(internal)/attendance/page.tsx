import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { ClipboardCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { TableFrame } from "@/components/data-table-shell";
import { Pagination } from "@/components/pagination";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parsePageParam } from "@/lib/query-params";
import { isValidIsoDateString } from "@/lib/utils";
import { listSessions } from "@/lib/db/sessions";
import { listAssignableLocations } from "@/lib/db/locations";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Attendance");
  return { title: translate("metaTitle") };
}

const PAGE_SIZE = 25;
// Default window: last 4 weeks + next 2 — today's classes on top of the
// list, recent history one click away. Time-travel beyond that via dates.
const DEFAULT_FROM_DAYS = -27;
const DEFAULT_TO_DAYS = 14;

type AttendancePageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

function isoDaysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export default async function AttendancePage({
  searchParams,
}: AttendancePageProps) {
  await requirePermission(PERMISSIONS.ATTENDANCE_VIEW);
  const translate = await getTranslations("Attendance");
  const formatter = await getFormatter();

  const query = await searchParams;
  const fromParam = query.from?.trim() ?? "";
  const toParam = query.to?.trim() ?? "";
  const from = isValidIsoDateString(fromParam)
    ? fromParam
    : isoDaysFromToday(DEFAULT_FROM_DAYS);
  const to = isValidIsoDateString(toParam)
    ? toParam
    : isoDaysFromToday(DEFAULT_TO_DAYS);
  const location = query.location || "";
  const statusInput =
    query.status === "SCHEDULED" || query.status === "CANCELLED"
      ? query.status
      : "";
  const statusFilter = statusInput || undefined;
  const page = parsePageParam(query.page);

  // The course filter matches the discipline select on the booking page in
  // spirit — here we list courses directly (they are few in a single dojo).
  const locations = await listAssignableLocations();

  const courseName = query.course?.trim() ?? "";
  const result = await listSessions({
    fromDate: new Date(`${from}T00:00:00`),
    toDate: new Date(`${to}T00:00:00`),
    courseNameContains: courseName || undefined,
    locationId: location || undefined,
    status: statusFilter,
    page,
    pageSize: PAGE_SIZE,
  });
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      <PageHeader
        icon={ClipboardCheck}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SectionCard
        title={translate("sessionsTitle")}
        description={translate("sessionsDescription")}
      >
        <div className="flex flex-col gap-4">
          <FilterBar embedded>
            <form className="flex flex-wrap items-end gap-3">
              <FilterField
                label={translate("filters.from")}
                htmlFor="attendance-from"
              >
                <Input
                  id="attendance-from"
                  name="from"
                  type="date"
                  defaultValue={from}
                  className="w-36"
                />
              </FilterField>
              <FilterField
                label={translate("filters.to")}
                htmlFor="attendance-to"
              >
                <Input
                  id="attendance-to"
                  name="to"
                  type="date"
                  defaultValue={to}
                  className="w-36"
                />
              </FilterField>
              <FilterField
                label={translate("filters.course")}
                htmlFor="attendance-course"
              >
                <Input
                  id="attendance-course"
                  name="course"
                  placeholder={translate("filters.coursePlaceholder")}
                  defaultValue={query.course ?? ""}
                  className="w-44"
                />
              </FilterField>
              <FilterField
                label={translate("filters.location")}
                htmlFor="attendance-location"
              >
                <AutoSubmitSelect
                  name="location"
                  id="attendance-location"
                  defaultValue={location || "ALL"}
                  options={[
                    { value: "ALL", label: translate("filters.allLocations") },
                    ...locations.map((entry) => ({
                      value: entry.id,
                      label: entry.name,
                    })),
                  ]}
                />
              </FilterField>
              <FilterField
                label={translate("filters.status")}
                htmlFor="attendance-status"
              >
                <AutoSubmitSelect
                  name="status"
                  id="attendance-status"
                  defaultValue={statusInput || "ALL"}
                  options={[
                    { value: "ALL", label: translate("filters.allStatuses") },
                    {
                      value: "SCHEDULED",
                      label: translate("filters.scheduled"),
                    },
                    {
                      value: "CANCELLED",
                      label: translate("filters.cancelled"),
                    },
                  ]}
                />
              </FilterField>
              <Button type="submit" size="sm" variant="outline">
                {translate("filters.filter")}
              </Button>
              <Link
                href="/attendance"
                className="text-muted-foreground pb-2 text-sm hover:underline"
              >
                {translate("filters.clear")}
              </Link>
            </form>
          </FilterBar>

          {result.sessions.length === 0 ? (
            <EmptyState
              icon="sessions"
              title={translate("empty.title")}
              description={translate("empty.description")}
            />
          ) : (
            <>
              <TableFrame>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{translate("table.date")}</TableHead>
                      <TableHead>{translate("table.time")}</TableHead>
                      <TableHead>{translate("table.course")}</TableHead>
                      <TableHead>{translate("table.location")}</TableHead>
                      <TableHead>{translate("table.trainer")}</TableHead>
                      <TableHead>{translate("table.status")}</TableHead>
                      <TableHead>{translate("table.marked")}</TableHead>
                      <TableHead>
                        <span className="sr-only">
                          {translate("table.openSheet")}
                        </span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.sessions.map((session) => (
                      <TableRow key={session.id}>
                        <TableCell className="text-sm font-medium">
                          {formatDay(session.date)}
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono text-xs">
                          {session.startTime}–{session.endTime}
                        </TableCell>
                        <TableCell className="text-sm">
                          {session.courseName}
                        </TableCell>
                        <TableCell className="text-sm">
                          {session.locationName}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {session.trainerName ?? "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              session.status === "CANCELLED"
                                ? "destructive"
                                : "outline"
                            }
                          >
                            {session.status === "CANCELLED"
                              ? translate("status.cancelled")
                              : translate("status.scheduled")}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {session.marked === 0
                            ? translate("table.notMarked")
                            : translate("table.markedSummary", {
                                marked: session.marked,
                                trained: session.trained,
                              })}
                        </TableCell>
                        <TableCell>
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/sessions/${session.id}`}>
                              {translate("table.openSheet")}
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableFrame>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                totalCount={result.totalCount}
              />
            </>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
