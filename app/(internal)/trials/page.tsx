import Link from "next/link";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  LayoutGrid,
  List as ListIcon,
  Phone,
  RotateCcw,
  Target,
  TrendingUp,
  XCircle,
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
import { ConfirmDialog } from "@/components/confirm-dialog";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  getDirectTrialStageTransitions,
  getFollowUpDueTrials,
  listTrials,
  TRIAL_STAGE_TRANSITIONS,
  type TrialRow,
  type TrialStageValue,
} from "@/lib/db/trials";
import { setTrialStageAction } from "@/lib/actions/trials";
import { listActivePlansForSelection } from "@/lib/db/memberships";
import {
  getCommunicationsSettings,
  getMembershipsSettings,
} from "@/lib/settings";
import {
  parseTrialStage,
  parseTrialView,
  type TrialView,
} from "@/lib/schemas/trial";
import { cn, trialStageTintClass } from "@/lib/utils";
import { ConvertTrialSheet } from "./convert-trial-sheet";

import { normalizeSearchParams } from "@/lib/query-params";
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

const BOARD_STAGES: TrialStageValue[] = ["NEW", "CONTACTED", "FIRST_CLASS"];

type TrialsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function TrialsPage({ searchParams }: TrialsPageProps) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const canBill = hasPermission(user.permissions, PERMISSIONS.MEMBERSHIPS_EDIT);
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Trials");
  const formatter = await getFormatter();
  const [membershipsSettings, communications] = await Promise.all([
    getMembershipsSettings(),
    getCommunicationsSettings(),
  ]);
  const { currency } = membershipsSettings;
  const stageFilter = parseTrialStage(query.stage);
  const view: TrialView = parseTrialView(query.view);

  const { rows, convertedThisMonth, lostCount } = await listTrials();
  const plans = canBill ? await listActivePlansForSelection() : [];
  const followUpDue = getFollowUpDueTrials(
    rows,
    new Date(),
    communications.trialFollowUpDaysAfterJoin,
  );
  // Default view: the open pipeline. CONVERTED/LOST leads appear via their
  // stage filters.
  const visible = stageFilter
    ? rows.filter((row) => row.stage === stageFilter)
    : rows.filter((row) => row.stage !== "CONVERTED" && row.stage !== "LOST");

  const stageCounts: Record<TrialStageValue, number> = {
    NEW: 0,
    CONTACTED: 0,
    FIRST_CLASS: 0,
    CONVERTED: 0,
    LOST: 0,
  };
  for (const row of rows) {
    stageCounts[row.stage] += 1;
  }
  const openTrials =
    stageCounts.NEW + stageCounts.CONTACTED + stageCounts.FIRST_CLASS;
  const closed = convertedThisMonth + lostCount;
  const conversionRate =
    closed > 0 ? Math.round((convertedThisMonth / closed) * 100) : null;
  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  function trialsHref(next: {
    stage?: TrialStageValue | null;
    view?: TrialView;
  }): string {
    const params = new URLSearchParams();
    const stage = next.stage === undefined ? stageFilter : next.stage;
    const nextView = next.view ?? view;
    if (stage) params.set("stage", stage);
    if (nextView === "board") params.set("view", "board");
    const queryString = params.toString();
    return queryString ? `/trials?${queryString}` : "/trials";
  }

  function contactDetails(trial: TrialRow) {
    const email = trial.email ?? trial.guardianEmail;
    const phone = trial.phone ?? trial.guardianPhone;
    const viaGuardian =
      !trial.email &&
      !trial.phone &&
      Boolean(trial.guardianEmail || trial.guardianPhone || trial.guardianName);
    const channel: "email" | "phone" | "none" = email
      ? "email"
      : phone
        ? "phone"
        : "none";
    return { email, phone, viaGuardian, channel };
  }

  function stageActions(trial: TrialRow) {
    if (!canEdit) return null;
    const transitions = TRIAL_STAGE_TRANSITIONS[trial.stage] ?? [];
    if (transitions.length === 0) {
      return <span className="text-muted-foreground text-xs">—</span>;
    }
    const canMarkContacted =
      (trial.stage === "NEW" || trial.stage === "FIRST_CLASS") &&
      transitions.includes("CONTACTED");
    const canReopen =
      trial.stage === "LOST" && transitions.includes("CONTACTED");
    const canLose = transitions.includes("LOST");
    const directTransitions = getDirectTrialStageTransitions(trial.stage);
    return (
      <div className="flex flex-wrap items-center gap-2">
        {directTransitions.length > 0 ? (
          <form
            action={setTrialStageAction}
            className="flex items-center gap-2"
          >
            <input type="hidden" name="studentId" value={trial.studentId} />
            <select
              name="stage"
              defaultValue=""
              required
              aria-label={`${translate("pipeline.moveTo")} — ${trial.name}`}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-md border px-2 text-xs outline-none focus-visible:ring-2"
            >
              <option value="" disabled>
                {translate("pipeline.movePlaceholder")}
              </option>
              {directTransitions.map((stage) => (
                <option key={stage} value={stage}>
                  {translate(`stages.${stage}`)}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="h-8 px-2 text-xs"
              aria-label={`${translate("pipeline.apply")} — ${trial.name}`}
            >
              <CheckCircle2 aria-hidden="true" className="size-4" />
              {translate("pipeline.apply")}
            </Button>
          </form>
        ) : null}
        {canMarkContacted ? (
          <form action={setTrialStageAction}>
            <input type="hidden" name="studentId" value={trial.studentId} />
            <input type="hidden" name="stage" value="CONTACTED" />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="h-8 px-2 text-xs"
              aria-label={`${translate("actions.markContacted")} — ${trial.name}`}
            >
              <Phone aria-hidden="true" className="size-4" />
              {translate("actions.markContacted")}
            </Button>
          </form>
        ) : null}
        {canReopen ? (
          <form action={setTrialStageAction}>
            <input type="hidden" name="studentId" value={trial.studentId} />
            <input type="hidden" name="stage" value="CONTACTED" />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              className="h-8 px-2 text-xs"
              aria-label={`${translate("actions.reopen")} — ${trial.name}`}
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              {translate("actions.reopen")}
            </Button>
          </form>
        ) : null}
        {canLose ? (
          <form
            id={`lose-trial-${trial.studentId}`}
            action={setTrialStageAction}
          >
            <input type="hidden" name="studentId" value={trial.studentId} />
            <input type="hidden" name="stage" value="LOST" />
            <input type="hidden" name="confirmed" value="1" />
            <ConfirmDialog
              title={translate("actions.markLostTitle")}
              description={translate("actions.markLostDescription", {
                name: trial.name,
              })}
              confirmLabel={translate("actions.markLostConfirm")}
              formId={`lose-trial-${trial.studentId}`}
            >
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive-text h-8 px-2 text-xs"
                aria-label={`${translate("actions.markLost")} — ${trial.name}`}
              >
                <XCircle aria-hidden="true" className="size-4" />
                {translate("actions.markLost")}
              </Button>
            </ConfirmDialog>
          </form>
        ) : null}
        {transitions.includes("CONVERTED") ? (
          <ConvertTrialSheet
            studentId={trial.studentId}
            studentName={trial.name}
            studentMeta={[
              trial.disciplineNames.join(", "),
              trial.locationNames.join(", ") ||
                translate("pipeline.noLocation"),
            ]
              .filter(Boolean)
              .join(" · ")}
            plans={plans}
            canBill={canBill}
            currency={currency}
            invoiceDueDays={membershipsSettings.invoiceDueDays}
            taxRatePercent={membershipsSettings.taxRatePercent}
          />
        ) : null}
      </div>
    );
  }

  function boardCard(trial: TrialRow) {
    const contact = contactDetails(trial);
    return (
      <div
        key={trial.studentId}
        className="bg-background border-border/70 flex flex-col gap-2 rounded-md border p-3 text-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <UiLink
            href={`/students/${trial.studentId}`}
            className="font-medium"
            dir="auto"
          >
            {trial.name}
          </UiLink>
          <Badge
            variant="secondary"
            className={cn("text-xs", trialStageTintClass(trial.stage))}
          >
            {translate("pipeline.days", { count: trial.daysInTrial })}
          </Badge>
        </div>
        <p className="text-muted-foreground text-xs">
          {[
            trial.disciplineNames.join(" · "),
            trial.locationNames.join(", ") || translate("pipeline.noLocation"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="text-xs">
          {trial.trialBookedFor ? (
            <span>
              {translate("pipeline.bookedLabel")}:{" "}
              {formatDate(trial.trialBookedFor)}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {translate("pipeline.notBooked")}
            </span>
          )}
        </p>
        <p className="text-muted-foreground text-xs">
          {trial.lastAttendedAt
            ? translate("pipeline.lastTrained", {
                date: formatDate(trial.lastAttendedAt),
              })
            : translate("pipeline.neverTrained")}
        </p>
        {contact.channel === "none" ? (
          <span className="text-muted-foreground text-xs">
            {translate("pipeline.noContact")}
          </span>
        ) : (
          <div className="flex flex-col gap-1 text-xs">
            {contact.email ? (
              <a
                href={`mailto:${contact.email}`}
                className="focus-visible:ring-ring/50 break-words hover:underline focus-visible:ring-2 focus-visible:outline-none"
                dir="auto"
              >
                {contact.email}
              </a>
            ) : null}
            {contact.phone ? (
              <a
                href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                className={
                  contact.email
                    ? "text-muted-foreground focus-visible:ring-ring/50 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    : "focus-visible:ring-ring/50 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                }
                dir="auto"
              >
                {contact.phone}
              </a>
            ) : null}
            <div className="flex flex-wrap items-center gap-1">
              <Badge variant="outline" className="text-xs">
                {translate(`channel.${contact.channel}`)}
              </Badge>
              {contact.viaGuardian ? (
                <span className="text-muted-foreground">
                  {trial.guardianName
                    ? translate("pipeline.guardianName", {
                        name: trial.guardianName,
                      })
                    : translate("pipeline.guardian")}
                </span>
              ) : null}
            </div>
          </div>
        )}
        {canEdit ? stageActions(trial) : null}
      </div>
    );
  }

  const boardStages: TrialStageValue[] = stageFilter
    ? [stageFilter]
    : BOARD_STAGES;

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

      {followUpDue.length > 0 ? (
        <InfoCallout tone="warning" title={translate("followUp.title")}>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {followUpDue.slice(0, 3).map((item) => (
              <span
                key={item.trial.studentId}
                className="inline-flex flex-wrap items-center gap-2"
              >
                {translate(
                  item.source === "attended"
                    ? "followUp.attended"
                    : item.source === "booked"
                      ? "followUp.booked"
                      : "followUp.joined",
                  { name: item.trial.name, days: item.daysSince },
                )}
                {canEdit ? (
                  <form action={setTrialStageAction}>
                    <input
                      type="hidden"
                      name="studentId"
                      value={item.trial.studentId}
                    />
                    <input type="hidden" name="stage" value="CONTACTED" />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      aria-label={`${translate("actions.markContacted")} — ${item.trial.name}`}
                    >
                      <Phone aria-hidden="true" className="size-3.5" />
                      {translate("actions.markContacted")}
                    </Button>
                  </form>
                ) : null}
              </span>
            ))}
            {followUpDue.length > 3 ? (
              <span>
                {translate("followUp.more", {
                  count: followUpDue.length - 3,
                })}
              </span>
            ) : null}
          </div>
        </InfoCallout>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={trialsHref({ stage: null })}
                aria-current={stageFilter ? undefined : "page"}
                className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                <Badge
                  variant={stageFilter ? "outline" : "default"}
                  className="tabular-nums"
                >
                  {translate("filters.open")} · {openTrials}
                </Badge>
              </Link>
              {STAGE_ORDER.map((stage) => (
                <Link
                  key={stage}
                  href={trialsHref({ stage })}
                  aria-current={stageFilter === stage ? "page" : undefined}
                  className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  <Badge
                    variant={stageFilter === stage ? "default" : "outline"}
                    className="tabular-nums"
                  >
                    {translate(`stages.${stage}`)} · {stageCounts[stage]}
                  </Badge>
                </Link>
              ))}
            </div>
            <div
              role="group"
              aria-label={translate("view.aria")}
              className="inline-flex items-center rounded-md border p-0.5"
            >
              <Link
                href={trialsHref({ view: "list" })}
                aria-current={view === "list" ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2",
                  view === "list"
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <ListIcon aria-hidden="true" className="size-3.5" />
                {translate("view.list")}
              </Link>
              <Link
                href={trialsHref({ view: "board" })}
                aria-current={view === "board" ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium outline-none focus-visible:ring-2",
                  view === "board"
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <LayoutGrid aria-hidden="true" className="size-3.5" />
                {translate("view.board")}
              </Link>
            </div>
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
                      <Link href={trialsHref({ stage: null })}>
                        <RotateCcw aria-hidden="true" className="size-4" />
                        {translate("filters.all")}
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : view === "board" ? (
              <div className="grid gap-4 p-4 md:grid-cols-3">
                {boardStages.map((stage) => {
                  const stageRows = visible.filter(
                    (row) => row.stage === stage,
                  );
                  return (
                    <div
                      key={stage}
                      className="border-border/70 bg-muted/20 flex flex-col gap-3 rounded-lg border p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                          {translate(`stages.${stage}`)}
                        </span>
                        <Badge variant="secondary" className="tabular-nums">
                          {stageCounts[stage]}
                        </Badge>
                      </div>
                      {stageRows.length === 0 ? (
                        <p className="text-muted-foreground text-xs">
                          {translate("board.emptyColumn")}
                        </p>
                      ) : (
                        stageRows.map((trial) => boardCard(trial))
                      )}
                    </div>
                  );
                })}
              </div>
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
                      <TableHead className="hidden xl:table-cell">
                        {translate("pipeline.bookedFor")}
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
                    {visible.map((trial) => {
                      const contact = contactDetails(trial);
                      return (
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
                              {[
                                trial.disciplineNames.join(" · "),
                                trial.locationNames.join(", ") ||
                                  translate("pipeline.noLocation"),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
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
                          <TableCell className="text-muted-foreground hidden text-xs tabular-nums xl:table-cell">
                            {trial.trialBookedFor
                              ? formatDate(trial.trialBookedFor)
                              : "—"}
                          </TableCell>
                          <TableCell className="hidden text-xs tabular-nums md:table-cell">
                            {trial.lastAttendedAt
                              ? formatDate(trial.lastAttendedAt)
                              : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                            {contact.channel === "none" ? (
                              translate("pipeline.noContact")
                            ) : (
                              <div className="flex flex-col gap-1">
                                {contact.email ? (
                                  <a
                                    href={`mailto:${contact.email}`}
                                    className="focus-visible:ring-ring/50 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                                    dir="auto"
                                  >
                                    {contact.email}
                                  </a>
                                ) : null}
                                {contact.phone ? (
                                  <a
                                    href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}
                                    className={
                                      contact.email
                                        ? "text-muted-foreground focus-visible:ring-ring/50 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                                        : "focus-visible:ring-ring/50 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                                    }
                                    dir="auto"
                                  >
                                    {contact.phone}
                                  </a>
                                ) : null}
                                <div className="flex flex-wrap items-center gap-1">
                                  <Badge variant="outline" className="text-xs">
                                    {translate(`channel.${contact.channel}`)}
                                  </Badge>
                                  {contact.viaGuardian ? (
                                    <span className="text-muted-foreground">
                                      {trial.guardianName
                                        ? translate("pipeline.guardianName", {
                                            name: trial.guardianName,
                                          })
                                        : translate("pipeline.guardian")}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            )}
                          </TableCell>
                          {canEdit ? (
                            <TableCell>{stageActions(trial)}</TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableFrame>
            )}
          </SectionCard>
        </div>

        <aside className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <StatCard
              label={translate("stats.open")}
              value={openTrials}
              tone="accent"
              icon={<Activity aria-hidden="true" className="size-4" />}
            />
            <StatCard
              label={translate("stats.followUp")}
              value={followUpDue.length}
              tone={followUpDue.length > 0 ? "warning" : "neutral"}
              icon={<Phone aria-hidden="true" className="size-4" />}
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
