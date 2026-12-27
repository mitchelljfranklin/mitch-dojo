import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, ClipboardCheck, Download, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getSessionRoster } from "@/lib/db/attendance";
import { AttendanceForm } from "@/components/attendance-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Attendance");
  return { title: translate("metaTitle") };
}

type SessionAttendancePageProps = {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function SessionAttendancePage({
  params,
  searchParams,
}: SessionAttendancePageProps) {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_VIEW);
  const translate = await getTranslations("Attendance.session");
  const translateAttendance = await getTranslations("Attendance");
  const formatter = await getFormatter();
  const canMark = hasPermission(user.permissions, PERMISSIONS.ATTENDANCE_MARK);

  const { sessionId } = await params;
  const query = await searchParams;
  // Default: only students training this course's discipline. `?scope=all`
  // widens to everyone at the location for drop-ins.
  const includeAll = query.scope === "all";
  const { session, roster } = await getSessionRoster(sessionId, {
    includeAll,
  });
  if (!session) {
    notFound();
  }
  const formattedDate = formatter.dateTime(session.date, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const isCancelled = session.status === "CANCELLED";
  const statusBadge = (
    <Badge
      variant="secondary"
      className={
        isCancelled
          ? "bg-muted text-muted-foreground text-xs"
          : "bg-info/10 text-info-text text-xs"
      }
    >
      {isCancelled
        ? translateAttendance("status.cancelled")
        : translateAttendance("status.scheduled")}
    </Badge>
  );
  const description =
    roster.length === 0
      ? undefined
      : canMark
        ? includeAll
          ? translate("markAll")
          : translate("markDiscipline", {
              discipline: session.disciplineName,
            })
        : translate("readOnly");

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateAttendance("title"), href: "/attendance" },
          { label: session.courseName, href: `/classes/${session.courseId}` },
          { label: formattedDate },
        ]}
      />

      <PageHeader
        icon={ClipboardCheck}
        title={session.courseName}
        meta={
          <>
            <Badge variant="outline">{session.locationName}</Badge>
            <Badge variant="secondary">{session.disciplineName}</Badge>
            <span className="text-muted-foreground font-mono text-xs">
              {session.startTime}–{session.endTime}
            </span>
            {statusBadge}
            {session.trainerName ? (
              <span className="text-muted-foreground text-xs">
                {translate("trainer", { name: session.trainerName })}
              </span>
            ) : null}
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <a
                href={`/api/sessions/${session.id}/attendance-pdf${includeAll ? "?scope=all" : ""}`}
                download
              >
                <Download aria-hidden="true" className="size-4" />
                {translate("downloadPdf")}
              </a>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/classes/${session.courseId}`}>
                <ArrowLeft
                  aria-hidden="true"
                  className="size-4 rtl:rotate-180"
                />
                {translate("backToCourse")}
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <SectionCard
          className="lg:col-span-2"
          title={translate("attendanceTitle")}
          description={description}
          actions={
            <Button asChild variant="outline" size="sm">
              <Link
                href={
                  includeAll
                    ? `/sessions/${session.id}`
                    : `/sessions/${session.id}?scope=all`
                }
              >
                <Users aria-hidden="true" className="size-4" />
                {includeAll
                  ? translate("showDiscipline")
                  : translate("showEveryone")}
              </Link>
            </Button>
          }
        >
          {roster.length > 0 ? (
            <AttendanceForm
              sessionId={session.id}
              canMark={canMark}
              students={roster.map((entry) => ({
                studentId: entry.studentId,
                name: `${entry.firstName} ${entry.lastName}`,
                photoKey: entry.photoKey,
                status: entry.status,
                source: entry.source,
              }))}
            />
          ) : (
            <EmptyState
              icon="attendance"
              compact
              title={
                includeAll
                  ? translate("emptyAll", { location: session.locationName })
                  : translate("emptyDiscipline", {
                      discipline: session.disciplineName,
                      location: session.locationName,
                    })
              }
              description={translate("assignHint", {
                discipline: session.disciplineName,
                location: session.locationName,
              })}
            />
          )}
        </SectionCard>

        <SectionCard
          title={formattedDate}
          description={
            session.trainerName
              ? translate("trainer", { name: session.trainerName })
              : undefined
          }
        >
          <dl className="flex flex-col gap-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">
                {translateAttendance("table.course")}
              </dt>
              <dd className="text-end font-medium" dir="auto">
                <UiLink href={`/classes/${session.courseId}`}>
                  {session.courseName}
                </UiLink>
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">
                {translateAttendance("table.time")}
              </dt>
              <dd className="text-end font-mono text-xs">
                {session.startTime}–{session.endTime}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">
                {translateAttendance("table.location")}
              </dt>
              <dd className="text-end font-medium">{session.locationName}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">
                {translateAttendance("table.status")}
              </dt>
              <dd className="text-end">{statusBadge}</dd>
            </div>
          </dl>
        </SectionCard>
      </div>
    </div>
  );
}
