import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  AlertTriangle,
  Award,
  CalendarDays,
  ClipboardCheck,
  Gauge,
  LayoutDashboard,
  Plus,
  Receipt,
  Target,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ProgressBar, StackedProgressBar } from "@/components/progress-bar";
import { ScoreRing } from "@/components/score-ring";
import { SectionCard } from "@/components/section-card";
import { ScoreStatCard, StatCard } from "@/components/stat-card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableFrame } from "@/components/data-table-shell";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { AUDIT_ACTION_LABELS } from "@/lib/db/audit-types";
import { listAuditLogs } from "@/lib/db/audit";
import { getFailedEmailCount } from "@/lib/db/email-log";
import { listUpcomingGradingEvents } from "@/lib/db/gradings";
import { listIncidents } from "@/lib/db/incidents";
import {
  getOverdueInvoiceSummary,
  listActivePlansForSelection,
  listOverdueStudents,
} from "@/lib/db/memberships";
import {
  getAttendanceRates,
  getAttendanceStatusBreakdown,
} from "@/lib/db/reports";
import { ensureUpcomingSessions, listSessions } from "@/lib/db/sessions";
import {
  countActiveStudentsJoinedThisMonth,
  listStudents,
} from "@/lib/db/students";
import {
  listTrials,
  TRIAL_STAGE_TRANSITIONS,
  type TrialStageValue,
  type TrialRow,
} from "@/lib/db/trials";
import {
  getMembershipsSettings,
  getOrganizationSettings,
} from "@/lib/settings";
import { ATTENDANCE_STATUSES } from "@/lib/schemas/attendance";
import {
  cn,
  incidentSeverityTintClass,
  ScoreThresholds,
  trialStageTintClass,
} from "@/lib/utils";
import { ConvertTrialSheet } from "../trials/convert-trial-sheet";

export const dynamic = "force-dynamic";

const ATTENDANCE_WINDOW_DAYS = 90;

const ATTENDANCE_BAR_TONES = {
  PRESENT: "success",
  LATE: "warning",
  EXCUSED: "muted",
  ABSENT: "danger",
} as const;

const ATTENDANCE_DOT_CLASSES = {
  PRESENT: "bg-success",
  LATE: "bg-warning",
  EXCUSED: "bg-muted-foreground",
  ABSENT: "bg-destructive",
} as const;

function formatTime(
  value: string,
  formatter: Awaited<ReturnType<typeof getFormatter>>,
): string {
  const [hours, minutes] = value.split(":").map(Number);
  return formatter.dateTime(
    new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0)),
    { hour: "numeric", minute: "2-digit", timeZone: "UTC" },
  );
}

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Dashboard");
  return { title: translate("metaTitle") };
}

export default async function DashboardPage() {
  // The dashboard is the landing page every signed-in staff member reaches —
  // requiring a permission here would redirect to /dashboard in a loop for
  // roles without it. Gate content, not the page itself.
  const user = await requireUser();
  const translate = await getTranslations("Dashboard");
  const translateClasses = await getTranslations("Classes");
  const translateStudents = await getTranslations("Students");
  const translateAttendance = await getTranslations("Attendance");
  const translateTrials = await getTranslations("Trials");
  const translateIncidents = await getTranslations("Incidents");
  const translateMemberships = await getTranslations("Memberships");
  const translateGradings = await getTranslations("Belts.gradings");
  const translateAudit = await getTranslations("Admin.audit");
  const formatter = await getFormatter();
  const organization = await getOrganizationSettings();

  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const canCreateStudent = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_CREATE,
  );
  const canEditStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_EDIT,
  );
  const canViewClasses = hasPermission(
    user.permissions,
    PERMISSIONS.CLASSES_VIEW,
  );
  const canEditClasses = hasPermission(
    user.permissions,
    PERMISSIONS.CLASSES_EDIT,
  );
  const canViewAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_VIEW,
  );
  const canEditAttendance = hasPermission(
    user.permissions,
    PERMISSIONS.ATTENDANCE_MARK,
  );
  const canViewMemberships = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_VIEW,
  );
  const canEditMemberships = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_EDIT,
  );
  const canViewAnalytics = hasPermission(
    user.permissions,
    PERMISSIONS.ANALYTICS_VIEW,
  );
  const canViewBelts = hasPermission(user.permissions, PERMISSIONS.BELTS_VIEW);
  const canViewIncidents = hasPermission(
    user.permissions,
    PERMISSIONS.INCIDENTS_VIEW,
  );
  const canManageIncidents = hasPermission(
    user.permissions,
    PERMISSIONS.INCIDENTS_MANAGE,
  );
  const canLogIncident = canViewIncidents && canManageIncidents;
  const canViewAudit = hasPermission(user.permissions, PERMISSIONS.AUDIT_VIEW);

  const now = new Date();
  const today = new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );

  const [
    overdue,
    memberships,
    failedEmails,
    activeStudentsResult,
    newActiveThisMonth,
    trialRows,
    plans,
    classesToday,
    overdueSummary,
    attendanceRates,
    attendanceBreakdown,
    openIncidents,
    upcomingGradings,
    recentActivity,
  ] = await Promise.all([
    canViewMemberships ? listOverdueStudents(5) : Promise.resolve([]),
    canViewMemberships || canEditMemberships
      ? getMembershipsSettings()
      : Promise.resolve({
          currency: "USD",
          invoiceDueDays: 14,
          taxRatePercent: 0,
        }),
    canViewAudit ? getFailedEmailCount() : Promise.resolve(0),
    canViewStudents
      ? listStudents({ status: "ACTIVE", page: 1, pageSize: 1 })
      : Promise.resolve(null),
    canViewStudents ? countActiveStudentsJoinedThisMonth() : Promise.resolve(0),
    canViewStudents ? listTrials() : Promise.resolve(null),
    canEditStudents && canEditMemberships
      ? listActivePlansForSelection()
      : Promise.resolve([]),
    canViewClasses
      ? ensureUpcomingSessions().then(() =>
          listSessions({
            fromDate: today,
            toDate: today,
            page: 1,
            pageSize: 100,
          }),
        )
      : Promise.resolve(null),
    canViewMemberships ? getOverdueInvoiceSummary() : Promise.resolve(null),
    canViewAnalytics
      ? getAttendanceRates(ATTENDANCE_WINDOW_DAYS)
      : Promise.resolve(null),
    canViewAnalytics
      ? getAttendanceStatusBreakdown(ATTENDANCE_WINDOW_DAYS)
      : Promise.resolve(null),
    canViewIncidents
      ? listIncidents({ status: "OPEN" })
      : Promise.resolve(null),
    canViewBelts ? listUpcomingGradingEvents(2) : Promise.resolve(null),
    canViewAudit
      ? listAuditLogs({ page: 1, pageSize: 3 })
      : Promise.resolve(null),
  ]);

  const { currency } = memberships;
  const activeStudents = activeStudentsResult?.totalCount ?? 0;
  const openTrialRows =
    trialRows?.rows.filter(
      (row) => row.stage !== "CONVERTED" && row.stage !== "LOST",
    ) ?? [];
  const openTrials = openTrialRows.length;
  const followUpTrials = openTrialRows.filter(
    (row) => row.stage === "NEW" || row.stage === "CONTACTED",
  ).length;
  const todaySessions = classesToday?.sessions ?? [];
  const activeTodaySessions = todaySessions.filter(
    (session) => session.status !== "CANCELLED",
  );
  const todayClasses = activeTodaySessions.length;
  const disciplineCount = new Set(
    activeTodaySessions.map((session) => session.disciplineName),
  ).size;
  const overdueCount = overdueSummary?.count ?? 0;
  const overdueTotalCents = overdueSummary?.totalBalanceCents ?? 0;
  const oldestOverdueDays = overdueSummary?.oldestDaysOverdue ?? 0;
  const averageAttendance = attendanceRates?.averageRatePercent ?? null;
  const attendancePercent =
    averageAttendance !== null ? Math.round(averageAttendance) : null;
  const incidentRows = (openIncidents ?? []).slice(0, 2);
  const gradingRows = upcomingGradings ?? [];
  const activityRows = recentActivity?.entries ?? [];

  const hasStats =
    canViewStudents || canViewClasses || canViewMemberships || canViewAnalytics;
  const hasAttention = canViewMemberships || canViewIncidents || canViewAudit;
  const hasMain = canViewClasses || hasAttention || canViewStudents;
  const quickActions = [
    canCreateStudent
      ? {
          href: "/students/new",
          label: translateStudents("actions.new"),
          icon: Plus,
        }
      : null,
    canEditClasses
      ? {
          href: "/classes/new",
          label: translateClasses("actions.new"),
          icon: CalendarDays,
        }
      : null,
    canViewMemberships
      ? {
          href: canEditMemberships
            ? "/memberships/invoices?status=OPEN"
            : "/memberships/invoices",
          label: canEditMemberships
            ? translate("recordPayment")
            : translateMemberships("actions.invoices"),
          icon: Receipt,
        }
      : null,
    canViewAttendance
      ? {
          href: "/attendance",
          label: translateAttendance("title"),
          icon: ClipboardCheck,
        }
      : null,
    canLogIncident
      ? {
          href: "/incidents?new=1",
          label: translate("quickLogIncident"),
          icon: AlertTriangle,
        }
      : null,
    canCreateStudent
      ? {
          href: "/students/new?status=TRIAL",
          label: translate("quickNewTrial"),
          icon: Target,
        }
      : null,
  ].filter((action): action is NonNullable<typeof action> => action !== null);
  const hasSide =
    quickActions.length > 0 || canViewAnalytics || canViewBelts || canViewAudit;

  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const formatDay = (date: Date) =>
    formatter.dateTime(date, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatDateTime = (date: Date) =>
    formatter.dateTime(date, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  const formattedToday = formatter.dateTime(now, {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const breakdownItems = attendanceBreakdown
    ? ATTENDANCE_STATUSES.map((status) => {
        const count = attendanceBreakdown.counts[status];
        const percent =
          attendanceBreakdown.total > 0
            ? Math.round((count / attendanceBreakdown.total) * 100)
            : 0;
        return { status, count, percent };
      })
    : [];
  const breakdownSummary = breakdownItems
    .map(
      (item) =>
        `${translateAttendance(`status.${item.status}`)} ${item.percent}%`,
    )
    .join(" · ");
  const gradingDate = (date: Date) =>
    formatter.dateTime(date, {
      weekday: "short",
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    });

  const stageLabel = (stage: TrialStageValue) =>
    translateTrials(`stages.${stage}`);
  const auditActionLabel = (action: string) =>
    translateAudit.has(`actions.${action}`)
      ? translateAudit(`actions.${action}`)
      : (AUDIT_ACTION_LABELS[action] ?? action);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={LayoutDashboard}
        title={
          user.name
            ? translate("welcomeNamed", { name: user.name })
            : translate("welcome")
        }
        description={`${translate("overview", { org: organization.name })} · ${formattedToday}`}
        actions={
          <>
            {canViewAttendance && canEditAttendance ? (
              <Button asChild variant="outline">
                <Link href="/attendance">
                  <ClipboardCheck aria-hidden="true" className="size-4" />
                  {translate("markAttendance")}
                </Link>
              </Button>
            ) : null}
            {canViewClasses ? (
              <Button asChild variant="outline">
                <Link href="/classes/schedule">
                  <CalendarDays aria-hidden="true" className="size-4" />
                  {translateClasses("actions.schedule")}
                </Link>
              </Button>
            ) : null}
            {canCreateStudent ? (
              <Button asChild>
                <Link href="/students/new">
                  <Plus aria-hidden="true" className="size-4" />
                  {translateStudents("actions.new")}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {hasStats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {canViewStudents ? (
            <>
              <StatCard
                label={translate("stats.activeStudents")}
                value={activeStudents}
                tone="accent"
                icon={<Users className="size-4" aria-hidden="true" />}
                href="/students?status=ACTIVE"
                note={translate("statsNotes.newThisMonth", {
                  count: newActiveThisMonth,
                })}
              />
              <StatCard
                label={translate("stats.openTrials")}
                value={openTrials}
                tone="info"
                icon={<Target className="size-4" aria-hidden="true" />}
                href="/trials"
                note={translate("statsNotes.needFollowUp", {
                  count: followUpTrials,
                })}
              />
            </>
          ) : null}
          {canViewClasses ? (
            <StatCard
              label={translate("stats.classesToday")}
              value={todayClasses}
              icon={<CalendarDays className="size-4" aria-hidden="true" />}
              href="/classes/schedule"
              note={
                disciplineCount > 0
                  ? translate("statsNotes.disciplines", {
                      count: disciplineCount,
                    })
                  : undefined
              }
            />
          ) : null}
          {canViewMemberships ? (
            <StatCard
              label={translate("stats.overduePayments")}
              value={money(overdueTotalCents)}
              tone={overdueCount > 0 ? "danger" : "neutral"}
              icon={<Receipt className="size-4" aria-hidden="true" />}
              href="/memberships/invoices?status=OVERDUE"
              note={
                overdueCount > 0
                  ? translate("statsNotes.overdueDetail", {
                      count: overdueCount,
                      days: oldestOverdueDays,
                    })
                  : translate("statsNotes.allCurrent")
              }
            />
          ) : null}
          {canViewAnalytics ? (
            <ScoreStatCard
              label={translate("stats.attendanceRate")}
              score={
                averageAttendance !== null ? averageAttendance / 100 : null
              }
              tone="accent"
              icon={<Gauge className="size-4" aria-hidden="true" />}
              note={translate("statsNotes.lastDays", {
                days: ATTENDANCE_WINDOW_DAYS,
              })}
            />
          ) : null}
        </div>
      ) : null}

      {hasMain || hasSide ? (
        <div
          className={
            hasMain && hasSide
              ? "grid gap-4 lg:grid-cols-3 lg:items-start"
              : "flex flex-col gap-4"
          }
        >
          {hasMain ? (
            <div
              className={cn(
                "flex min-w-0 flex-col gap-4",
                hasSide && "lg:col-span-2",
              )}
            >
              {canViewClasses ? (
                <SectionCard
                  title={translate("classesTitle")}
                  description={translate("classesCount", {
                    count: todayClasses,
                  })}
                  actions={
                    <UiLink href="/classes/schedule">
                      {translateClasses("actions.schedule")}
                    </UiLink>
                  }
                >
                  {todaySessions.length === 0 ? (
                    <EmptyState
                      icon="sessions"
                      title={translate("classesEmpty")}
                      compact
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      {todaySessions.slice(0, 4).map((session) => (
                        <div
                          key={session.id}
                          className="border-border/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span className="bg-muted text-muted-foreground font-subtext grid size-10 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums">
                              {formatTime(session.startTime, formatter)}
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                              <span
                                className="truncate text-sm font-medium"
                                dir="auto"
                              >
                                {session.courseName}
                              </span>
                              <span
                                className="text-muted-foreground truncate text-xs"
                                dir="auto"
                              >
                                {[
                                  session.locationName,
                                  session.trainerName,
                                  session.disciplineName,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                              {session.status === "CANCELLED" &&
                              session.cancelledByBreakName ? (
                                <span
                                  className="text-muted-foreground text-xs"
                                  dir="auto"
                                >
                                  {translate("cancelledByBreak", {
                                    name: session.cancelledByBreakName,
                                  })}
                                </span>
                              ) : null}
                              {session.status !== "CANCELLED" &&
                              session.eligible > 0 ? (
                                <div className="flex max-w-xs items-center gap-2">
                                  <div className="min-w-0 flex-1">
                                    <ProgressBar
                                      value={Math.min(
                                        100,
                                        Math.round(
                                          (session.marked / session.eligible) *
                                            100,
                                        ),
                                      )}
                                      label={translate("rosterProgressAria", {
                                        marked: session.marked,
                                        eligible: session.eligible,
                                      })}
                                      tone="success"
                                    />
                                  </div>
                                  <span className="text-muted-foreground text-xs tabular-nums">
                                    {translate("rosterProgress", {
                                      marked: session.marked,
                                      eligible: session.eligible,
                                    })}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant="secondary"
                              className={
                                session.status === "CANCELLED"
                                  ? "bg-muted text-muted-foreground text-xs"
                                  : session.marked > 0
                                    ? "bg-success/10 text-success-text text-xs"
                                    : "bg-info/10 text-info-text text-xs"
                              }
                            >
                              {session.status === "CANCELLED"
                                ? translateAttendance("status.cancelled")
                                : session.marked > 0
                                  ? translate("classesMarked", {
                                      marked: session.marked,
                                      trained: session.trained,
                                    })
                                  : translateAttendance("status.scheduled")}
                            </Badge>
                            {session.status !== "CANCELLED" &&
                            session.marked === 0 ? (
                              <span className="text-muted-foreground text-xs">
                                {translate("classesNotMarked")}
                              </span>
                            ) : null}
                            {canViewAttendance &&
                            session.status !== "CANCELLED" ? (
                              <Button
                                asChild
                                size="sm"
                                variant={
                                  canEditAttendance && session.marked === 0
                                    ? "default"
                                    : "outline"
                                }
                              >
                                <Link href={`/sessions/${session.id}`}>
                                  <ClipboardCheck
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                  {canEditAttendance
                                    ? translate("markAttendance")
                                    : translate("openSession")}
                                </Link>
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              ) : null}

              {hasAttention ? (
                <SectionCard
                  title={translate("attentionTitle")}
                  description={translate("attentionDescription")}
                  actions={
                    canViewMemberships ? (
                      <UiLink href="/memberships/invoices?status=OVERDUE">
                        {translate("viewAll")}
                      </UiLink>
                    ) : undefined
                  }
                >
                  {overdue.length === 0 &&
                  incidentRows.length === 0 &&
                  failedEmails === 0 ? (
                    <EmptyState
                      icon="generic"
                      title={translate("attentionEmpty")}
                      compact
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      {overdue.map((row) => (
                        <div
                          key={row.invoiceId}
                          className="border-border/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                        >
                          <div className="min-w-0">
                            <div className="font-medium" dir="auto">
                              {row.studentName}
                            </div>
                            <div className="text-muted-foreground text-xs">
                              {translate("invoiceDue", {
                                number: row.invoiceNumber,
                                date: formatDay(row.dueDate),
                              })}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant="secondary"
                              className="bg-destructive/10 text-destructive-text text-xs"
                            >
                              {translate("daysOverdue", {
                                days: row.daysOverdue,
                              })}
                            </Badge>
                            <span className="text-end text-sm font-medium tabular-nums">
                              {money(row.balanceCents)}
                            </span>
                            <Button asChild size="sm" variant="outline">
                              <Link
                                href={`/memberships/invoices/${row.invoiceId}`}
                              >
                                <Receipt
                                  aria-hidden="true"
                                  className="size-4"
                                />
                                {canEditMemberships
                                  ? translate("recordPayment")
                                  : translate("viewInvoice")}
                              </Link>
                            </Button>
                          </div>
                        </div>
                      ))}
                      {incidentRows.map((incident) => (
                        <div
                          key={incident.id}
                          className="border-border/60 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="bg-destructive/10 text-destructive-text grid size-8 shrink-0 place-items-center rounded-lg">
                              <AlertTriangle
                                aria-hidden="true"
                                className="size-4"
                              />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium" dir="auto">
                                {incident.title}
                              </div>
                              <div
                                className="text-muted-foreground text-xs"
                                dir="auto"
                              >
                                {formatDay(incident.occurredAt)}
                                {incident.locationName
                                  ? ` · ${incident.locationName}`
                                  : ""}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant="secondary"
                              className={cn(
                                "text-xs",
                                incidentSeverityTintClass(incident.severity),
                              )}
                            >
                              {translateIncidents(
                                `severity.${incident.severity}`,
                              )}
                            </Badge>
                            <Button asChild size="sm" variant="outline">
                              <Link href={`/incidents/${incident.id}`}>
                                <AlertTriangle
                                  aria-hidden="true"
                                  className="size-4"
                                />
                                {translate("review")}
                              </Link>
                            </Button>
                          </div>
                        </div>
                      ))}
                      {failedEmails > 0 ? (
                        <div className="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                          <div className="flex min-w-0 items-center gap-3">
                            <AlertTriangle
                              aria-hidden="true"
                              className="text-destructive-text size-4 shrink-0"
                            />
                            <div>
                              <div className="font-medium">
                                {translate("failedEmails", {
                                  count: failedEmails,
                                })}
                              </div>
                              <div className="text-muted-foreground text-xs">
                                {translate("failedEmailsHint")}
                              </div>
                            </div>
                          </div>
                          <Button asChild size="sm" variant="outline">
                            <Link href="/admin/email-log?emailStatus=FAILED">
                              <AlertTriangle
                                aria-hidden="true"
                                className="size-4"
                              />
                              {translate("review")}
                            </Link>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  )}
                </SectionCard>
              ) : null}

              {canViewStudents ? (
                <SectionCard
                  flush
                  title={translate("trialTitle")}
                  description={translate("trialDescription", {
                    count: openTrials,
                  })}
                  actions={
                    <UiLink href="/trials">
                      {translate("trialOpenPipeline")}
                    </UiLink>
                  }
                >
                  {openTrialRows.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        icon="trials"
                        title={translate("trialEmpty")}
                        compact
                      />
                    </div>
                  ) : (
                    <TableFrame embedded>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>
                              {translateTrials("pipeline.lead")}
                            </TableHead>
                            <TableHead>
                              {translateTrials("pipeline.stage")}
                            </TableHead>
                            <TableHead>
                              {translateTrials("pipeline.inTrial")}
                            </TableHead>
                            {canEditStudents ? (
                              <TableHead>
                                <span className="sr-only">
                                  {translate("actionsColumn")}
                                </span>
                              </TableHead>
                            ) : null}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {openTrialRows.slice(0, 4).map((trial: TrialRow) => (
                            <TableRow key={trial.studentId}>
                              <TableCell>
                                <div className="flex min-w-0 flex-col">
                                  <UiLink
                                    href={`/students/${trial.studentId}`}
                                    dir="auto"
                                  >
                                    {trial.name}
                                  </UiLink>
                                  <span
                                    className="text-muted-foreground text-xs"
                                    dir="auto"
                                  >
                                    {(trial.email ??
                                      trial.phone ??
                                      trial.guardianEmail ??
                                      trial.locationNames.join(", ")) ||
                                      "—"}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant="secondary"
                                  className={cn(
                                    "text-xs",
                                    trialStageTintClass(trial.stage),
                                  )}
                                >
                                  {stageLabel(trial.stage)}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-muted-foreground text-xs tabular-nums">
                                {translate("trialDays", {
                                  days: trial.daysInTrial,
                                })}
                              </TableCell>
                              {canEditStudents ? (
                                <TableCell>
                                  {TRIAL_STAGE_TRANSITIONS[
                                    trial.stage
                                  ].includes("CONVERTED") ? (
                                    <ConvertTrialSheet
                                      studentId={trial.studentId}
                                      studentName={trial.name}
                                      studentMeta={[
                                        trial.disciplineNames.join(", "),
                                        trial.locationNames.join(", "),
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                      plans={plans}
                                      canBill={canEditMemberships}
                                      currency={currency}
                                      invoiceDueDays={
                                        memberships.invoiceDueDays
                                      }
                                      taxRatePercent={
                                        memberships.taxRatePercent
                                      }
                                    />
                                  ) : (
                                    <Button asChild size="sm" variant="outline">
                                      <Link
                                        href={`/trials?stage=${trial.stage}`}
                                      >
                                        <Target
                                          aria-hidden="true"
                                          className="size-4"
                                        />
                                        {translate("review")}
                                      </Link>
                                    </Button>
                                  )}
                                </TableCell>
                              ) : null}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableFrame>
                  )}
                </SectionCard>
              ) : null}
            </div>
          ) : null}

          {hasSide ? (
            <aside className="flex min-w-0 flex-col gap-4">
              {quickActions.length > 0 ? (
                <SectionCard title={translate("quickTitle")}>
                  <div className="flex flex-col gap-2">
                    {quickActions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <Button
                          key={`${action.href}-${action.label}`}
                          asChild
                          variant="outline"
                          className="w-full justify-start"
                        >
                          <Link href={action.href}>
                            <Icon aria-hidden="true" className="size-4" />
                            {action.label}
                          </Link>
                        </Button>
                      );
                    })}
                  </div>
                </SectionCard>
              ) : null}

              {canViewAnalytics ? (
                <SectionCard
                  title={translate("healthTitle")}
                  description={translate("healthDescription", {
                    days: ATTENDANCE_WINDOW_DAYS,
                  })}
                >
                  {attendancePercent === null ||
                  !attendanceBreakdown ||
                  attendanceBreakdown.total === 0 ? (
                    <EmptyState
                      icon="reports"
                      title={translate("healthEmpty")}
                      compact
                    />
                  ) : (
                    <div className="flex flex-col gap-4">
                      <div className="flex items-center gap-4">
                        <ScoreRing
                          score={attendancePercent / 100}
                          ariaLabel={translate("healthAria", {
                            percent: attendancePercent,
                          })}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium tabular-nums">
                            {translate("healthAverage", {
                              percent: attendancePercent,
                            })}
                          </p>
                          <div className="mt-2">
                            <ProgressBar
                              value={attendancePercent}
                              label={translate("healthAria", {
                                percent: attendancePercent,
                              })}
                              tone={
                                attendancePercent >= ScoreThresholds.green * 100
                                  ? "rag-green"
                                  : attendancePercent >=
                                      ScoreThresholds.amber * 100
                                    ? "rag-amber"
                                    : "rag-red"
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-2">
                        <span className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                          {translate("healthBreakdownLabel")}
                        </span>
                        <StackedProgressBar
                          label={translate("healthBreakdownAria", {
                            summary: breakdownSummary,
                          })}
                          segments={breakdownItems.map((item) => ({
                            value: item.count,
                            tone: ATTENDANCE_BAR_TONES[item.status],
                            label: `${translateAttendance(`status.${item.status}`)} ${item.percent}%`,
                          }))}
                        />
                        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                          {breakdownItems.map((item) => (
                            <span
                              key={item.status}
                              className="text-muted-foreground inline-flex items-center gap-1.5 text-xs tabular-nums"
                            >
                              <span
                                className={cn(
                                  "size-2 rounded-full",
                                  ATTENDANCE_DOT_CLASSES[item.status],
                                )}
                                aria-hidden="true"
                              />
                              {translateAttendance(`status.${item.status}`)}{" "}
                              {item.percent}%
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </SectionCard>
              ) : null}

              {canViewBelts ? (
                <SectionCard
                  title={translate("gradingsTitle")}
                  description={translate("gradingsDescription")}
                >
                  {gradingRows.length === 0 ? (
                    <EmptyState
                      icon="belts"
                      title={translate("gradingsEmpty")}
                      compact
                    />
                  ) : (
                    <div className="flex flex-col gap-3">
                      {gradingRows.slice(0, 1).map((event) => (
                        <div
                          key={event.id}
                          className="flex flex-col gap-2 rounded-lg border p-3 text-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-2">
                              <Award
                                aria-hidden="true"
                                className="text-muted-foreground mt-0.5 size-4 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-medium" dir="auto">
                                  {event.name}
                                </div>
                                <div
                                  className="text-muted-foreground text-xs"
                                  dir="auto"
                                >
                                  {gradingDate(event.date)}
                                  {event.locationName
                                    ? ` · ${event.locationName}`
                                    : ""}
                                </div>
                              </div>
                            </div>
                            <Badge
                              variant="secondary"
                              className="bg-info/10 text-info-text text-xs"
                            >
                              {translateGradings(`status.${event.status}`)}
                            </Badge>
                          </div>
                          <ProgressBar
                            value={
                              event.studentCount > 0
                                ? Math.round(
                                    (event.promotedCount / event.studentCount) *
                                      100,
                                  )
                                : 0
                            }
                            label={translate("gradingsProgressAria", {
                              promoted: event.promotedCount,
                              total: event.studentCount,
                            })}
                            tone="accent"
                          />
                          <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                            <span>
                              {translate("gradingsCandidates", {
                                count: event.studentCount,
                              })}
                              {" · "}
                              {translate("gradingsPending", {
                                count: event.pendingCount,
                              })}
                            </span>
                            <Button asChild size="sm" variant="outline">
                              <Link
                                href={`/belts/${event.disciplineId}/gradings/${event.id}`}
                              >
                                <Award aria-hidden="true" className="size-4" />
                                {translate("openGrading")}
                              </Link>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              ) : null}

              {canViewAudit ? (
                <SectionCard
                  title={translate("activityTitle")}
                  actions={
                    <UiLink href="/admin/audit">{translate("viewAll")}</UiLink>
                  }
                >
                  {activityRows.length === 0 ? (
                    <EmptyState
                      icon="audit"
                      title={translate("activityEmpty")}
                      compact
                    />
                  ) : (
                    <div className="flex flex-col gap-3">
                      {activityRows.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-start gap-3 text-sm"
                        >
                          <span
                            className="bg-primary mt-1.5 size-2 shrink-0 rounded-full"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium" dir="auto">
                                {entry.user.id
                                  ? entry.user.name
                                  : translateAudit("deletedUser")}
                              </span>
                              <span className="text-muted-foreground">
                                {auditActionLabel(entry.action)}
                              </span>
                            </div>
                            <div className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                              {entry.entityName || entry.entityType ? (
                                <span dir="auto">
                                  {entry.entityName ?? entry.entityType}
                                </span>
                              ) : null}
                              <span>{formatDateTime(entry.createdAt)}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              ) : null}
            </aside>
          ) : null}
        </div>
      ) : !hasMain && !hasSide && !hasStats ? (
        <SectionCard
          title={translate("startsTitle")}
          description={translate("startsDescription")}
        >
          <p className="text-muted-foreground text-sm">
            {translate("startsBodyBefore")}
            <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
              Ctrl K
            </kbd>{" "}
            {translate("or")}{" "}
            <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
              ?
            </kbd>
            {translate("startsBodyAfter")}
          </p>
        </SectionCard>
      ) : null}
    </div>
  );
}
