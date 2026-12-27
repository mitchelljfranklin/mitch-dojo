import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  AlertTriangle,
  CalendarDays,
  Gauge,
  LayoutDashboard,
  Receipt,
  Target,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Link as UiLink } from "@/components/ui/link";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { ScoreStatCard, StatCard } from "@/components/stat-card";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getFailedEmailCount } from "@/lib/db/email-log";
import { listInvoices, listOverdueStudents } from "@/lib/db/memberships";
import { getAttendanceRates } from "@/lib/db/reports";
import { ensureUpcomingSessions, listSessions } from "@/lib/db/sessions";
import { listStudents } from "@/lib/db/students";
import { listTrials } from "@/lib/db/trials";
import {
  getMembershipsSettings,
  getOrganizationSettings,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

const ATTENDANCE_WINDOW_DAYS = 30;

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
  const formatter = await getFormatter();
  const organization = await getOrganizationSettings();
  const canViewMemberships = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_VIEW,
  );
  const canViewAudit = hasPermission(user.permissions, PERMISSIONS.AUDIT_VIEW);
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const canViewClasses = hasPermission(
    user.permissions,
    PERMISSIONS.CLASSES_VIEW,
  );
  const canViewAnalytics = hasPermission(
    user.permissions,
    PERMISSIONS.ANALYTICS_VIEW,
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    overdue,
    memberships,
    failedEmails,
    activeStudentsResult,
    trialRows,
    classesToday,
    overdueInvoices,
    attendanceRates,
  ] = await Promise.all([
    canViewMemberships ? listOverdueStudents(5) : Promise.resolve([]),
    canViewMemberships
      ? getMembershipsSettings()
      : Promise.resolve({ currency: "USD" }),
    canViewAudit ? getFailedEmailCount() : Promise.resolve(0),
    canViewStudents
      ? listStudents({ status: "ACTIVE", page: 1, pageSize: 1 })
      : Promise.resolve(null),
    canViewStudents ? listTrials() : Promise.resolve(null),
    canViewClasses
      ? ensureUpcomingSessions().then(() =>
          listSessions({
            fromDate: today,
            toDate: today,
            page: 1,
            pageSize: 10,
          }),
        )
      : Promise.resolve(null),
    canViewMemberships
      ? listInvoices({ overdueOnly: true }, 1, 1)
      : Promise.resolve(null),
    canViewAnalytics
      ? getAttendanceRates(ATTENDANCE_WINDOW_DAYS)
      : Promise.resolve(null),
  ]);

  const { currency } = memberships;
  const activeStudents = activeStudentsResult?.totalCount ?? 0;
  const openTrials =
    trialRows?.rows.filter(
      (row) => row.stage !== "CONVERTED" && row.stage !== "LOST",
    ).length ?? 0;
  const todayClasses = classesToday?.totalCount ?? 0;
  const overdueCount = overdueInvoices?.total ?? 0;
  const averageAttendance = attendanceRates?.averageRatePercent ?? null;
  const hasStats =
    canViewStudents || canViewClasses || canViewMemberships || canViewAnalytics;

  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const formatDueDate = (date: Date) =>
    formatter.dateTime(date, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={LayoutDashboard}
        title={
          user.name
            ? translate("welcomeNamed", { name: user.name })
            : translate("welcome")
        }
        description={translate("overview", { org: organization.name })}
      />

      {hasStats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {canViewStudents ? (
            <>
              <StatCard
                label={translate("stats.activeStudents")}
                value={activeStudents}
                tone="accent"
                icon={<Users className="size-4" aria-hidden="true" />}
                href="/students?status=ACTIVE"
              />
              <StatCard
                label={translate("stats.openTrials")}
                value={openTrials}
                tone="info"
                icon={<Target className="size-4" aria-hidden="true" />}
                href="/trials"
              />
            </>
          ) : null}
          {canViewClasses ? (
            <StatCard
              label={translate("stats.classesToday")}
              value={todayClasses}
              icon={<CalendarDays className="size-4" aria-hidden="true" />}
              href="/classes/schedule"
            />
          ) : null}
          {canViewMemberships ? (
            <StatCard
              label={translate("stats.overduePayments")}
              value={overdueCount}
              tone={overdueCount > 0 ? "danger" : "neutral"}
              icon={<Receipt className="size-4" aria-hidden="true" />}
              href="/memberships/invoices?status=OVERDUE"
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
            />
          ) : null}
        </div>
      ) : null}

      {canViewAudit && failedEmails > 0 ? (
        <Link
          href="/admin/email-log?emailStatus=FAILED"
          className="bg-destructive/10 border-destructive/30 hover:bg-destructive/15 focus-visible:ring-ring flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors outline-none focus-visible:ring-2"
        >
          <AlertTriangle
            className="text-destructive-text mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {translate("failedEmails", { count: failedEmails })}
            </p>
            <p className="text-muted-foreground text-xs">
              {translate("failedEmailsHint")}
            </p>
          </div>
          <Badge
            variant="secondary"
            className="bg-destructive/10 text-destructive-text"
          >
            {translate("actionNeeded")}
          </Badge>
        </Link>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {canViewMemberships ? (
          <SectionCard
            className="lg:col-span-2"
            title={translate("overdueTitle")}
            description={translate("overdueSummary", {
              count: overdue.length,
            })}
            flush={overdue.length === 0}
            actions={
              overdue.length > 0 ? (
                <UiLink href="/memberships/invoices?status=OVERDUE">
                  {translate("viewAll")}
                </UiLink>
              ) : undefined
            }
          >
            {overdue.length > 0 ? (
              <div className="flex flex-col gap-2">
                {overdue.map((row) => (
                  <Link
                    key={row.invoiceId}
                    href={`/memberships/invoices/${row.invoiceId}`}
                    className="hover:bg-accent/40 focus-visible:ring-ring flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm outline-none focus-visible:ring-2"
                  >
                    <span className="font-medium" dir="auto">
                      {row.studentName}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {translate("invoiceDue", {
                        number: row.invoiceNumber,
                        date: formatDueDate(row.dueDate),
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="secondary"
                        className="bg-destructive/10 text-destructive-text"
                      >
                        {translate("daysOverdue", { days: row.daysOverdue })}
                      </Badge>
                      <span className="text-end tabular-nums">
                        {money(row.balanceCents)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : null}
          </SectionCard>
        ) : null}

        <SectionCard
          className={canViewMemberships ? undefined : "lg:col-span-3"}
          title={translate("startsTitle")}
          description={translate("startsDescription")}
        >
          <div className="flex flex-col gap-2 text-sm">
            <p className="text-muted-foreground">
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
            <UiLink
              variant="muted"
              href="/style-guide"
              className="mt-2 text-xs"
            >
              {translate("styleGuide")}
            </UiLink>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
