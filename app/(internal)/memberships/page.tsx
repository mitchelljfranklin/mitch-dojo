import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Clock,
  Power,
  PowerOff,
  Receipt,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  Wallet,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { StatCard } from "@/components/stat-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { SubmitButton } from "@/components/ui/submit-button";
import { PlanFormSheet } from "./plan-form-sheet";
import { GenerateInvoicesButton } from "./generate-invoices-button";
import {
  deleteMembershipPlanAction,
  toggleMembershipPlanActiveAction,
} from "@/lib/actions/memberships";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  getMembershipProgrammeSummary,
  listMembershipPlans,
  listUpcomingRenewals,
} from "@/lib/db/memberships";
import { getMembershipsSettings } from "@/lib/settings";
import type { BillingPeriod } from "@/lib/schemas/membership";
import { normalizeSearchParams } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Memberships");
  return { title: translate("metaTitle") };
}

type MembershipsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function MembershipsPage({
  searchParams,
}: MembershipsPageProps) {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const [
    plans,
    summary,
    upcomingRenewals,
    settings,
    query,
    translate,
    formatter,
  ] = await Promise.all([
    listMembershipPlans(),
    getMembershipProgrammeSummary(),
    listUpcomingRenewals(5),
    getMembershipsSettings(),
    searchParams.then(normalizeSearchParams),
    getTranslations("Memberships"),
    getFormatter(),
  ]);
  const { currency, autoGenerateInvoices, invoiceDueDays } = settings;
  const hasGatedPlan = plans.some(
    (plan) => plan.planType === "RECURRING" && plan.chargeOnlyWithAttendance,
  );
  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const formatShortDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    });

  let pausedNote = translate("summary.noPaused");
  if (summary.nextResume) {
    pausedNote = translate("summary.pausedResume", {
      name: summary.nextResume.studentName,
      days: summary.nextResume.daysUntil,
    });
  } else if (summary.pausedHoldCount > 0) {
    pausedNote = translate("summary.pausedNoResume", {
      count: summary.pausedHoldCount,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      {query.planError ? (
        <FlashToast variant="error" message={query.planError} />
      ) : null}
      <PageHeader
        icon={Wallet}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/memberships/invoices">
                <Receipt aria-hidden="true" className="size-4" />
                {translate("actions.invoices")}
              </Link>
            </Button>
            {canEdit ? (
              <Button asChild variant="outline">
                <Link href="/memberships/import">
                  <Upload aria-hidden="true" className="size-4" />
                  {translate("actions.import")}
                </Link>
              </Button>
            ) : null}
            {canEdit ? <GenerateInvoicesButton /> : null}
            {canEdit ? (
              <PlanFormSheet mode="create" currency={currency} />
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={translate("summary.mrr")}
          value={summary.estimatedMonthlyRecurringCents}
          formattedValue={money(summary.estimatedMonthlyRecurringCents)}
          note={translate("summary.mrrNote")}
          tone="success"
          icon={<RefreshCw aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("summary.activeMembers")}
          value={summary.activeMemberCount}
          note={translate("summary.activeMembersNote", {
            count: summary.recurringPlanCount,
          })}
          tone="info"
          icon={<Users aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("summary.pausedHolds")}
          value={summary.pausedHoldCount}
          note={pausedNote}
          tone="warning"
          icon={<Clock aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("summary.outstanding")}
          value={summary.outstandingCents}
          formattedValue={money(summary.outstandingCents)}
          note={translate("summary.outstandingNote", {
            count: summary.overdueInvoiceCount,
          })}
          tone="danger"
          icon={<Receipt aria-hidden="true" className="size-4" />}
        />
      </div>

      {plans.length === 0 ? (
        <EmptyState
          icon="memberships"
          title={translate("empty.title")}
          description={translate("empty.description")}
        />
      ) : (
        <SectionCard
          title={translate("plans.title")}
          description={translate("plans.description")}
          flush
        >
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("table.plan")}</TableHead>
                  <TableHead>{translate("table.type")}</TableHead>
                  <TableHead className="text-end">
                    {translate("table.price")}
                  </TableHead>
                  <TableHead className="text-end">
                    {translate("table.activeMembers")}
                  </TableHead>
                  {canEdit ? (
                    <TableHead className="w-56 text-end">
                      {translate("table.actions")}
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium" dir="auto">
                          {plan.name}
                        </span>
                        {!plan.isActive ? (
                          <Badge variant="secondary" className="text-xs">
                            {translate("plans.inactive")}
                          </Badge>
                        ) : null}
                        {plan.planType === "RECURRING" &&
                        plan.chargeOnlyWithAttendance ? (
                          <Badge
                            variant="secondary"
                            className="bg-warning/10 text-warning-text border-transparent text-xs"
                            title={translate("planType.attendanceGatedHint")}
                          >
                            {translate("planType.attendanceGated")}
                          </Badge>
                        ) : null}
                      </div>
                      {plan.description ? (
                        <div
                          className="text-muted-foreground max-w-md truncate text-xs"
                          dir="auto"
                        >
                          {plan.description}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {plan.planType === "RECURRING" ? (
                        <Badge variant="secondary">
                          {translate("planType.recurring")} ·{" "}
                          {translate(
                            `billingPeriod.${plan.billingPeriod as BillingPeriod}`,
                          )}
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          {translate("planType.oneOff")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {money(plan.priceCents)}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {plan.activeEnrollmentCount}
                    </TableCell>
                    {canEdit ? (
                      <TableCell>
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <PlanFormSheet
                            mode="edit"
                            currency={currency}
                            plan={{
                              id: plan.id,
                              name: plan.name,
                              description: plan.description ?? "",
                              planType: plan.planType,
                              billingPeriod: plan.billingPeriod,
                              price: (plan.priceCents / 100).toFixed(2),
                              isActive: plan.isActive,
                              chargeOnlyWithAttendance:
                                plan.chargeOnlyWithAttendance,
                              enrollmentCount: plan._count.enrollments,
                            }}
                          />
                          <form
                            id={`toggle-plan-${plan.id}`}
                            action={toggleMembershipPlanActiveAction}
                          >
                            <input
                              type="hidden"
                              name="planId"
                              value={plan.id}
                            />
                            <input
                              type="hidden"
                              name="isActive"
                              value={plan.isActive ? "false" : "true"}
                            />
                            <SubmitButton
                              type="submit"
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-xs"
                              icon={
                                plan.isActive ? (
                                  <PowerOff
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                ) : (
                                  <Power
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                )
                              }
                            >
                              {plan.isActive
                                ? translate("row.deactivate")
                                : translate("row.activate")}
                            </SubmitButton>
                          </form>
                          {plan._count.enrollments === 0 ? (
                            <form
                              id={`delete-plan-${plan.id}`}
                              action={deleteMembershipPlanAction}
                            >
                              <input
                                type="hidden"
                                name="planId"
                                value={plan.id}
                              />
                              <ConfirmDialog
                                title={translate("row.deleteTitle", {
                                  name: plan.name,
                                })}
                                description={translate("row.deleteDescription")}
                                confirmLabel={translate("row.delete")}
                                formId={`delete-plan-${plan.id}`}
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive-text h-8 px-2 text-xs"
                                >
                                  <Trash2
                                    aria-hidden="true"
                                    className="size-4"
                                  />
                                  {translate("row.delete")}
                                </Button>
                              </ConfirmDialog>
                            </form>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled
                              className="text-muted-foreground h-8 px-2 text-xs"
                              title={translate("row.deleteBlocked", {
                                count: plan._count.enrollments,
                              })}
                              aria-label={`${translate("row.delete")} — ${translate("row.deleteBlocked", { count: plan._count.enrollments })}`}
                            >
                              <Trash2 aria-hidden="true" className="size-4" />
                              {translate("row.delete")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        </SectionCard>
      )}

      <div
        className={
          hasGatedPlan
            ? "grid gap-4 lg:grid-cols-3 lg:items-start"
            : "grid gap-4"
        }
      >
        <SectionCard
          title={translate("billingRun.title")}
          className={hasGatedPlan ? "lg:col-span-2" : undefined}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">
                  {translate("billingRun.autoTitle")}
                </div>
                <div className="text-muted-foreground text-xs">
                  {autoGenerateInvoices
                    ? translate("billingRun.autoOn", { days: invoiceDueDays })
                    : translate("billingRun.autoOff")}
                </div>
              </div>
              <Badge
                variant="secondary"
                className={
                  autoGenerateInvoices
                    ? "bg-success/10 text-success-text border-transparent"
                    : undefined
                }
              >
                {autoGenerateInvoices
                  ? translate("billingRun.on")
                  : translate("billingRun.off")}
              </Badge>
            </div>
            <div className="border-t pt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {translate("billingRun.dueSoon")}
                </h3>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/memberships/invoices">
                    {translate("billingRun.viewInvoices")}
                  </Link>
                </Button>
              </div>
              {upcomingRenewals.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translate("billingRun.noUpcoming")}
                </p>
              ) : (
                <ul className="divide-border/60 divide-y">
                  {upcomingRenewals.map((renewal) => (
                    <li
                      key={renewal.enrollmentId}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span className="min-w-0">
                        {canViewStudents ? (
                          <Link
                            href={`/students/${renewal.studentId}`}
                            className="font-medium hover:underline"
                            dir="auto"
                          >
                            {renewal.studentName}
                          </Link>
                        ) : (
                          <span className="font-medium" dir="auto">
                            {renewal.studentName}
                          </span>
                        )}
                        <span className="text-muted-foreground ms-2 text-xs">
                          {renewal.planName}
                        </span>
                      </span>
                      <span className="text-muted-foreground flex items-center gap-3 text-xs tabular-nums">
                        <span>{formatShortDate(renewal.nextInvoiceDate)}</span>
                        <span className="text-foreground font-medium">
                          {money(renewal.priceCents)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </SectionCard>
        {hasGatedPlan ? (
          <InfoCallout
            tone="neutral"
            title={translate("planType.attendanceGated")}
          >
            {translate("planType.attendanceGatedHint")}
          </InfoCallout>
        ) : null}
      </div>
    </div>
  );
}
