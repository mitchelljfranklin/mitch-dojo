import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { LayoutDashboard } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Link as UiLink } from "@/components/ui/link";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getFailedEmailCount } from "@/lib/db/email-log";
import { listOverdueStudents } from "@/lib/db/memberships";
import {
  getMembershipsSettings,
  getOrganizationSettings,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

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
  const overdue = canViewMemberships ? await listOverdueStudents(5) : [];
  const { currency } = canViewMemberships
    ? await getMembershipsSettings()
    : { currency: "USD" };
  const failedEmails = canViewAudit ? await getFailedEmailCount() : 0;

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

      {canViewAudit && failedEmails > 0 ? (
        <Link
          href="/admin/email-log?emailStatus=FAILED"
          className="bg-destructive/10 border-destructive/30 hover:bg-destructive/15 flex items-center justify-between gap-4 rounded-xl border p-4 transition-colors"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {translate("failedEmails", { count: failedEmails })}
            </p>
            <p className="text-muted-foreground text-xs">
              {translate("failedEmailsHint")}
            </p>
          </div>
          <Badge variant="destructive">{translate("actionNeeded")}</Badge>
        </Link>
      ) : null}

      {canViewMemberships ? (
        <SectionCard
          title={translate("overdueTitle")}
          description={translate("overdueSummary", { count: overdue.length })}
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
                  className="hover:bg-accent/40 flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
                >
                  <span className="font-medium">{row.studentName}</span>
                  <span className="text-muted-foreground text-xs">
                    {translate("invoiceDue", {
                      number: row.invoiceNumber,
                      date: formatDueDate(row.dueDate),
                    })}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant="destructive">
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
          <UiLink variant="muted" href="/style-guide" className="mt-2 text-xs">
            {translate("styleGuide")}
          </UiLink>
        </div>
      </SectionCard>
    </div>
  );
}
