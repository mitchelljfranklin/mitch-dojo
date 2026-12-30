import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, ClipboardCheck, Download } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { AttendanceForm } from "@/components/attendance-form";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getSessionRoster } from "@/lib/db/attendance";
import { getCheckinToken } from "@/lib/db/checkin";

import { normalizeSearchParams } from "@/lib/query-params";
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
  const canMarkByPermission = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_MARK,
  );
  const canShareCheckin =
    canMarkByPermission ||
    hasPermission(user.permissions, PERMISSIONS.LOCATIONS_EDIT);
  const canViewClasses = hasPermission(
    user.permissions,
    PERMISSIONS.CLASSES_VIEW,
  );

  const { sessionId } = await params;
  const query = normalizeSearchParams(await searchParams);
  // Default: only students training this course's discipline. `?scope=all`
  // widens to everyone at the location for drop-ins.
  const includeAll = query.scope === "all";
  const { session, roster } = await getSessionRoster(sessionId, {
    includeAll,
  });
  if (!session) {
    notFound();
  }
  const isCancelled = session.status === "CANCELLED";
  const canMark = canMarkByPermission && !isCancelled;
  const checkinToken = canShareCheckin
    ? await getCheckinToken(session.locationId)
    : null;
  const formattedDate = formatter.dateTime(session.date, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const rosterKey = roster
    .map((entry) => `${entry.studentId}:${entry.status ?? ""}:${entry.source}`)
    .join("|");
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
      : isCancelled
        ? translate("cancelledReadOnly")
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
          {
            label: session.courseName,
            ...(canViewClasses ? { href: `/classes/${session.courseId}` } : {}),
          },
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
            {canViewClasses ? (
              <Button asChild variant="outline">
                <Link href={`/classes/${session.courseId}`}>
                  <ArrowLeft
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                  {translate("backToCourse")}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <AttendanceForm
        key={rosterKey}
        session={{
          id: session.id,
          courseId: session.courseId,
          courseName: session.courseName,
          disciplineName: session.disciplineName,
          locationName: session.locationName,
          trainerName: session.trainerName,
          dateLabel: formattedDate,
          startTime: session.startTime,
          endTime: session.endTime,
          status: session.status,
        }}
        canMark={canMark}
        canViewCourse={canViewClasses}
        students={roster.map((entry) => ({
          studentId: entry.studentId,
          name: `${entry.firstName} ${entry.lastName}`,
          photoKey: entry.photoKey,
          status: entry.status,
          source: entry.source,
        }))}
        initialNotes={session.notes ?? ""}
        description={description}
        includeAll={includeAll}
        scopeHref={
          includeAll
            ? `/sessions/${session.id}`
            : `/sessions/${session.id}?scope=all`
        }
        scopeLabel={
          includeAll ? translate("showDiscipline") : translate("showEveryone")
        }
        checkinHref={checkinToken ? `/checkin/${checkinToken}` : null}
      />
    </div>
  );
}
