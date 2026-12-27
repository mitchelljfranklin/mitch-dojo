import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  RotateCcw,
  Target,
  TrendingUp,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  listTrials,
  TRIAL_STAGE_TRANSITIONS,
  type TrialStageValue,
} from "@/lib/db/trials";
import { setTrialStageAction } from "@/lib/actions/trials";
import { listActivePlansForSelection } from "@/lib/db/memberships";
import { getMembershipsSettings } from "@/lib/settings";
import { cn, trialStageTintClass } from "@/lib/utils";
import { ConvertTrialSheet } from "./convert-trial-sheet";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Trials");
  return { title: translate("metaTitle") };
}

// Pipeline order: active stages first, closed at the bottom.
const STAGE_ORDER: TrialStageValue[] = [
  "NEW",
  "CONTACTED",
  "FIRST_CLASS",
  "CONVERTED",
  "LOST",
];

type TrialsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function TrialsPage({ searchParams }: TrialsPageProps) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const canBill = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const query = await searchParams;
  const translate = await getTranslations("Trials");
  const formatter = await getFormatter();
  const { currency } = await getMembershipsSettings();
  const stageFilter = STAGE_ORDER.find((stage) => stage === query.stage);

  const { rows, convertedThisMonth, lostCount } = await listTrials();
  const plans = canBill ? await listActivePlansForSelection() : [];
  // Default view: the open pipeline. CONVERTED/LOST leads appear via their
  // stage filters.
  const visible = stageFilter
    ? rows.filter((row) => row.stage === stageFilter)
    : rows.filter((row) => row.stage !== "CONVERTED" && row.stage !== "LOST");

  const openTrials = rows.filter(
    (row) => row.stage !== "CONVERTED" && row.stage !== "LOST",
  ).length;
  const closed = convertedThisMonth + lostCount;
  const conversionRate =
    closed > 0 ? Math.round((convertedThisMonth / closed) * 100) : null;
  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      <PageHeader
        icon={Target}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <Button asChild variant="outline">
            <Link href="/book" target="_blank">
              <ExternalLink aria-hidden="true" className="size-4" />
              {translate("actions.openBooking")}
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="order-2 flex min-w-0 flex-col gap-4 lg:order-1 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/trials"
              aria-current={stageFilter ? undefined : "page"}
              className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <Badge variant={stageFilter ? "outline" : "default"}>
                {translate("filters.open")}
              </Badge>
            </Link>
            {STAGE_ORDER.map((stage) => (
              <Link
                key={stage}
                href={`/trials?stage=${stage}`}
                aria-current={stageFilter === stage ? "page" : undefined}
                className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                <Badge variant={stageFilter === stage ? "default" : "outline"}>
                  {translate(`stages.${stage}`)}
                </Badge>
              </Link>
            ))}
          </div>

          <SectionCard
            flush
            title={translate("pipeline.title")}
            description={
              lostCount > 0
                ? translate("pipeline.lost", { count: lostCount })
                : translate("pipeline.noLost")
            }
          >
            {visible.length === 0 ? (
              <EmptyState
                icon="trials"
                title={
                  stageFilter
                    ? translate("pipeline.emptyFiltered")
                    : translate("pipeline.empty")
                }
                description=""
                compact
                action={
                  stageFilter ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href="/trials">
                        <RotateCcw aria-hidden="true" className="size-4" />
                        {translate("filters.all")}
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <TableFrame embedded>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{translate("pipeline.lead")}</TableHead>
                      <TableHead>{translate("pipeline.stage")}</TableHead>
                      <TableHead className="hidden md:table-cell">
                        {translate("pipeline.inTrial")}
                      </TableHead>
                      <TableHead className="hidden md:table-cell">
                        {translate("pipeline.lastClass")}
                      </TableHead>
                      <TableHead className="hidden lg:table-cell">
                        {translate("pipeline.contact")}
                      </TableHead>
                      {canEdit ? (
                        <TableHead>{translate("pipeline.moveTo")}</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((trial) => (
                      <TableRow key={trial.studentId}>
                        <TableCell>
                          <UiLink
                            href={`/students/${trial.studentId}`}
                            className="font-medium"
                            dir="auto"
                          >
                            {trial.name}
                          </UiLink>
                          <div className="text-muted-foreground text-xs">
                            {trial.locationNames.join(", ") ||
                              translate("pipeline.noLocation")}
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
                            {translate(`stages.${trial.stage}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden tabular-nums md:table-cell">
                          {translate("pipeline.days", {
                            count: trial.daysInTrial,
                          })}
                        </TableCell>
                        <TableCell className="hidden tabular-nums md:table-cell">
                          {trial.lastAttendedAt
                            ? formatDate(trial.lastAttendedAt)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                          {trial.email ?? trial.phone ?? "—"}
                        </TableCell>
                        {canEdit ? (
                          <TableCell>
                            {TRIAL_STAGE_TRANSITIONS[trial.stage].length ===
                            0 ? (
                              <span className="text-muted-foreground text-xs">
                                —
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <form
                                  action={setTrialStageAction}
                                  className="flex items-center gap-2"
                                >
                                  <input
                                    type="hidden"
                                    name="studentId"
                                    value={trial.studentId}
                                  />
                                  <select
                                    name="stage"
                                    defaultValue=""
                                    required
                                    aria-label={translate("pipeline.moveTo")}
                                    className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-md border px-2 text-xs outline-none focus-visible:ring-2"
                                  >
                                    <option value="" disabled>
                                      {translate("pipeline.movePlaceholder")}
                                    </option>
                                    {TRIAL_STAGE_TRANSITIONS[trial.stage].map(
                                      (stage) => (
                                        <option key={stage} value={stage}>
                                          {translate(`stages.${stage}`)}
                                        </option>
                                      ),
                                    )}
                                  </select>
                                  <Button
                                    type="submit"
                                    size="sm"
                                    variant="outline"
                                    className="h-8 px-2 text-xs"
                                  >
                                    <CheckCircle2
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                    {translate("pipeline.apply")}
                                  </Button>
                                </form>
                                {TRIAL_STAGE_TRANSITIONS[trial.stage].includes(
                                  "CONVERTED",
                                ) ? (
                                  <ConvertTrialSheet
                                    studentId={trial.studentId}
                                    studentName={trial.name}
                                    plans={plans}
                                    canBill={canBill}
                                    currency={currency}
                                  />
                                ) : null}
                              </div>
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
        </div>

        <aside className="order-1 flex flex-col gap-4 lg:order-2">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
            <StatCard
              label={translate("stats.open")}
              value={openTrials}
              tone="accent"
              icon={<Activity aria-hidden="true" className="size-4" />}
            />
            <StatCard
              label={translate("stats.converted")}
              value={convertedThisMonth}
              tone="success"
              icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
            />
            <StatCard
              label={translate("stats.conversionRate")}
              value={conversionRate}
              format="percent"
              tone="info"
              icon={<TrendingUp aria-hidden="true" className="size-4" />}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
