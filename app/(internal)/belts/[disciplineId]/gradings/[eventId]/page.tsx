import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Award,
  CheckCircle2,
  FileDown,
  RotateCcw,
  Send,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { FlashToast } from "@/components/flash-toast";
import { InfoCallout } from "@/components/info-callout";
import { ProgressBar } from "@/components/progress-bar";
import { GradingInviteRetryButton } from "@/components/grading-invite-retry-button";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  getGradingEvent,
  getGradingEventInvites,
  getGradingEventReadiness,
} from "@/lib/db/gradings";
import {
  bulkMarkGradingAbsentAction,
  closeGradingEventAction,
  recordGradingOutcomeAction,
  sendGradingInvitesAction,
} from "@/lib/actions/gradings";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts.gradings.event");
  return { title: translate("metaTitle") };
}

type GradingEventPageProps = {
  params: Promise<{ disciplineId: string; eventId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

function formatTimeValue(
  value: string,
  formatter: Awaited<ReturnType<typeof getFormatter>>,
): string {
  const [hours, minutes] = value.split(":").map(Number);
  return formatter.dateTime(
    new Date(Date.UTC(2000, 0, 1, hours ?? 0, minutes ?? 0)),
    { hour: "numeric", minute: "2-digit", timeZone: "UTC" },
  );
}

export default async function GradingEventPage({
  params,
  searchParams,
}: GradingEventPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.gradings");
  const translateEvent = await getTranslations("Belts.gradings.event");
  const translateBelts = await getTranslations("Belts");
  const formatter = await getFormatter();
  const { disciplineId, eventId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const event = await getGradingEvent(eventId);
  if (!event) {
    notFound();
  }
  const [readiness, invites] = await Promise.all([
    getGradingEventReadiness(event.id),
    getGradingEventInvites(event.id),
  ]);
  const inviteByStudent = new Map(
    invites.map((invite) => [invite.studentId, invite]),
  );
  const pendingCount = event.students.filter(
    (row) => row.outcome === "PENDING",
  ).length;
  const promotedCount = event.students.filter(
    (row) => row.outcome === "PROMOTED",
  ).length;
  const absentCount = event.students.filter(
    (row) => row.outcome === "ABSENT",
  ).length;
  const inviteSentCount = invites.filter(
    (invite) => invite.status === "SENT",
  ).length;
  const inviteFailedCount = invites.filter(
    (invite) => invite.status === "FAILED",
  ).length;
  const inviteNotSentCount = event.students.length - invites.length;
  const isOpen = event.status === "OPEN";
  const formattedDate = formatter.dateTime(event.date, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const formattedCreatedAt = event.createdAt
    ? formatter.dateTime(event.createdAt, {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const bulkAbsentFormId = `bulk-absent-${event.id}`;
  const bulkAbsentCount =
    query.bulkAbsent && /^\d+$/.test(query.bulkAbsent)
      ? Number(query.bulkAbsent)
      : null;

  return (
    <div className="flex flex-col gap-6">
      {query.created ? (
        <FlashToast variant="success" message={translate("created")} />
      ) : null}
      {bulkAbsentCount !== null ? (
        <FlashToast
          variant="success"
          message={translateEvent("bulkAbsent", { count: bulkAbsentCount })}
        />
      ) : null}
      {query.bulkError === "none" ||
      query.bulkError === "closed" ||
      query.bulkError === "missing" ? (
        <FlashToast
          variant="error"
          message={translateEvent(
            query.bulkError === "none"
              ? "bulkNone"
              : query.bulkError === "missing"
                ? "bulkMissing"
                : "bulkClosed",
          )}
        />
      ) : null}
      {query.inviteError === "closed" || query.inviteError === "missing" ? (
        <FlashToast
          variant="error"
          message={translateEvent(
            query.inviteError === "missing"
              ? "invites.missing"
              : "invites.closed",
          )}
        />
      ) : null}
      {query.outcomeError === "missing" ||
      query.outcomeError === "closed" ||
      query.outcomeError === "promotedLocked" ||
      query.outcomeError === "noTarget" ||
      query.outcomeError === "notHigher" ? (
        <FlashToast
          variant="error"
          message={translateEvent(`outcomeErrors.${query.outcomeError}`)}
        />
      ) : null}
      <Breadcrumbs
        segments={[
          { label: translateBelts("title"), href: "/belts" },
          {
            label: event.discipline.name,
            href: `/belts/${disciplineId}?tab=gradings`,
          },
          {
            label: translate("metaTitle"),
            href: `/belts/${disciplineId}?tab=gradings`,
          },
          { label: event.name },
        ]}
      />
      <PageHeader
        icon={Award}
        title={event.name}
        meta={
          <>
            <Badge variant="outline">{event.discipline.name}</Badge>
            <span className="text-muted-foreground text-sm tabular-nums">
              {formattedDate}
              {event.time ? ` · ${formatTimeValue(event.time, formatter)}` : ""}
            </span>
            {event.location ? (
              <span className="text-muted-foreground text-sm">
                {event.location.name}
              </span>
            ) : null}
            <Badge
              variant="secondary"
              className={
                isOpen
                  ? "bg-info/10 text-info-text text-xs"
                  : "bg-muted text-muted-foreground text-xs"
              }
            >
              {translate(`status.${event.status}`)}
            </Badge>
          </>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/gradings/${event.id}/candidate-list`} download>
                <FileDown aria-hidden="true" className="size-4" />
                {translateEvent("printCandidateList")}
              </a>
            </Button>
            {promotedCount > 0 ? (
              <Button asChild variant="outline" size="sm">
                <a href={`/api/gradings/${event.id}/certificates`} download>
                  <FileDown aria-hidden="true" className="size-4" />
                  {translateEvent("certificates")}
                </a>
              </Button>
            ) : null}
            {canEdit && isOpen ? (
              <>
                <form action={sendGradingInvitesAction}>
                  <input type="hidden" name="eventId" value={event.id} />
                  <input
                    type="hidden"
                    name="disciplineId"
                    value={disciplineId}
                  />
                  <SubmitButton
                    type="submit"
                    variant="outline"
                    icon={<Send aria-hidden="true" className="size-4" />}
                  >
                    {translateEvent("emailInvites")}
                  </SubmitButton>
                </form>
                <form
                  id={`close-grading-${event.id}`}
                  action={closeGradingEventAction}
                >
                  <input type="hidden" name="eventId" value={event.id} />
                  <input
                    type="hidden"
                    name="disciplineId"
                    value={disciplineId}
                  />
                  <ConfirmDialog
                    title={translateEvent("closeTitle")}
                    description={translateEvent("closeDescription")}
                    confirmLabel={translateEvent("close")}
                    formId={`close-grading-${event.id}`}
                  >
                    <Button type="button" variant="outline">
                      <CheckCircle2 aria-hidden="true" className="size-4" />
                      {translateEvent("close")}
                    </Button>
                  </ConfirmDialog>
                </form>
              </>
            ) : null}
          </>
        }
      />

      {query.closeError === "missing" ? (
        <FlashToast variant="error" message={translateEvent("closeMissing")} />
      ) : null}
      {query.closeError === "pending" ? (
        <InfoCallout tone="warning" title={translateEvent("close")}>
          <span role="alert">
            {translateEvent("closePendingError", { count: pendingCount })}
          </span>
        </InfoCallout>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <SectionCard
          className="min-w-0 lg:col-span-2"
          title={translateEvent("studentsTitle")}
          description={translateEvent("studentsDescription")}
          actions={
            canEdit && isOpen && pendingCount > 0 ? (
              <form
                id={bulkAbsentFormId}
                action={bulkMarkGradingAbsentAction}
                className="flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="eventId" value={event.id} />
                <input type="hidden" name="disciplineId" value={disciplineId} />
                <SubmitButton
                  type="submit"
                  variant="outline"
                  size="sm"
                  icon={<X aria-hidden="true" className="size-4" />}
                >
                  {translateEvent("bulkAbsentButton")}
                </SubmitButton>
              </form>
            ) : undefined
          }
        >
          {event.students.length === 0 ? (
            <EmptyState
              icon="belts"
              compact
              title={translateEvent("empty")}
              description=""
            />
          ) : (
            <div className="divide-border flex flex-col divide-y rounded-lg border">
              {event.students.map((row) => {
                const readinessRow = readiness.get(row.student.id);
                const invite = inviteByStudent.get(row.student.id);
                const progressPercent =
                  readinessRow?.requiredTrainings != null &&
                  readinessRow.requiredTrainings > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (readinessRow.trainingsTotal /
                            readinessRow.requiredTrainings) *
                            100,
                        ),
                      )
                    : readinessRow?.isEligible
                      ? 100
                      : 0;
                const meetsRequirement = readinessRow?.isEligible ?? false;
                const hasRecipient = Boolean(
                  row.student.email?.trim() ||
                  row.student.guardianEmail?.trim(),
                );
                const studentName = `${row.student.firstName} ${row.student.lastName}`;
                return (
                  <div key={row.id} className="flex flex-col gap-3 p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {canEdit && isOpen && row.outcome === "PENDING" ? (
                          <input
                            type="checkbox"
                            name="studentIds"
                            value={row.student.id}
                            form={bulkAbsentFormId}
                            aria-label={translateEvent("bulkSelectAria", {
                              name: studentName,
                            })}
                            className="border-input accent-primary mt-1 size-4 rounded border"
                          />
                        ) : null}
                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="font-medium" dir="auto">
                            {studentName}
                          </span>
                          <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                            {readinessRow?.currentBeltName ? (
                              <span className="bg-card border-border/60 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium">
                                {readinessRow.currentBeltColor ? (
                                  <span
                                    aria-hidden="true"
                                    className="border-border size-3 rounded-full border"
                                    style={{
                                      backgroundColor:
                                        readinessRow.currentBeltColor,
                                    }}
                                  />
                                ) : null}
                                {readinessRow.currentBeltName}
                              </span>
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                {translateEvent("readiness.unranked")}
                              </Badge>
                            )}
                            <span>
                              {translateEvent("target", {
                                belt: row.targetBeltRangeEntry?.name ?? "—",
                              })}
                            </span>
                          </div>
                          {readinessRow && row.outcome === "PENDING" ? (
                            <div className="flex max-w-xs flex-col gap-1">
                              <ProgressBar
                                value={progressPercent}
                                tone={meetsRequirement ? "success" : "warning"}
                                label={translateEvent(
                                  "readiness.trainingsAria",
                                  {
                                    current: readinessRow.trainingsTotal,
                                    required:
                                      readinessRow.requiredTrainings ?? "—",
                                  },
                                )}
                              />
                              <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
                                <span>
                                  {readinessRow.requiredTrainings !== null
                                    ? translateEvent("readiness.trainings", {
                                        current: readinessRow.trainingsTotal,
                                        required:
                                          readinessRow.requiredTrainings,
                                      })
                                    : translateEvent(
                                        "readiness.trainingsNoRequirement",
                                        {
                                          current: readinessRow.trainingsTotal,
                                        },
                                      )}
                                </span>
                                <Badge
                                  variant="secondary"
                                  className={
                                    meetsRequirement
                                      ? "bg-success/10 text-success-text text-xs"
                                      : "bg-warning/10 text-warning-text text-xs"
                                  }
                                >
                                  {meetsRequirement
                                    ? translateEvent("readiness.meets")
                                    : translateEvent("readiness.below")}
                                </Badge>
                                {readinessRow.trainingsCredit > 0 ? (
                                  <Badge variant="outline" className="text-xs">
                                    {translateEvent("readiness.credit", {
                                      count: readinessRow.trainingsCredit,
                                    })}
                                  </Badge>
                                ) : null}
                              </div>
                            </div>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {invite ? (
                              invite.status === "SENT" ? (
                                <Badge
                                  variant="secondary"
                                  className="bg-success/10 text-success-text text-xs"
                                >
                                  {translateEvent("invites.sent")}
                                </Badge>
                              ) : (
                                <Badge
                                  variant="secondary"
                                  className="bg-warning/10 text-warning-text text-xs"
                                >
                                  {translateEvent("invites.failed")}
                                </Badge>
                              )
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                {hasRecipient
                                  ? translateEvent("invites.notSent")
                                  : translateEvent("invites.noEmail")}
                              </Badge>
                            )}
                            {invite?.errorMessage ? (
                              <span
                                className="text-muted-foreground max-w-xs truncate"
                                title={invite.errorMessage}
                              >
                                {invite.errorMessage}
                              </span>
                            ) : null}
                            {invite &&
                            invite.status === "FAILED" &&
                            canEdit &&
                            isOpen &&
                            row.outcome === "PENDING" ? (
                              <GradingInviteRetryButton
                                logId={invite.id}
                                studentName={studentName}
                              />
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="secondary"
                          className={
                            row.outcome === "PROMOTED"
                              ? "bg-success/10 text-success-text text-xs"
                              : row.outcome === "ABSENT"
                                ? "bg-warning/10 text-warning-text text-xs"
                                : "bg-info/10 text-info-text text-xs"
                          }
                        >
                          {translateEvent(`outcomes.${row.outcome}`)}
                        </Badge>
                        {canEdit && isOpen ? (
                          <>
                            {row.outcome !== "PROMOTED" ? (
                              <form action={recordGradingOutcomeAction}>
                                <input
                                  type="hidden"
                                  name="eventId"
                                  value={event.id}
                                />
                                <input
                                  type="hidden"
                                  name="studentId"
                                  value={row.student.id}
                                />
                                <input
                                  type="hidden"
                                  name="outcome"
                                  value="PROMOTED"
                                />
                                <SubmitButton
                                  type="submit"
                                  size="sm"
                                  icon={
                                    <Award
                                      aria-hidden="true"
                                      className="size-4"
                                    />
                                  }
                                >
                                  {translateEvent("promote")}
                                </SubmitButton>
                              </form>
                            ) : null}
                            {row.outcome !== "PROMOTED" ? (
                              row.outcome !== "ABSENT" ? (
                                <form action={recordGradingOutcomeAction}>
                                  <input
                                    type="hidden"
                                    name="eventId"
                                    value={event.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="studentId"
                                    value={row.student.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="outcome"
                                    value="ABSENT"
                                  />
                                  <SubmitButton
                                    type="submit"
                                    size="sm"
                                    variant="ghost"
                                    icon={
                                      <X
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    }
                                  >
                                    {translateEvent("absent")}
                                  </SubmitButton>
                                </form>
                              ) : (
                                <form action={recordGradingOutcomeAction}>
                                  <input
                                    type="hidden"
                                    name="eventId"
                                    value={event.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="studentId"
                                    value={row.student.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="outcome"
                                    value="PENDING"
                                  />
                                  <SubmitButton
                                    type="submit"
                                    size="sm"
                                    variant="ghost"
                                    icon={
                                      <RotateCcw
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    }
                                  >
                                    {translateEvent("reset")}
                                  </SubmitButton>
                                </form>
                              )
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <aside className="flex min-w-0 flex-col gap-4">
          <SectionCard title={translateEvent("detailsTitle")}>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateEvent("discipline")}
                </dt>
                <dd className="text-end font-medium" dir="auto">
                  <Link
                    href={`/belts/${event.discipline.id}`}
                    className="hover:underline"
                  >
                    {event.discipline.name}
                  </Link>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateEvent("date")}
                </dt>
                <dd className="text-end tabular-nums">{formattedDate}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateEvent("time")}
                </dt>
                <dd className="text-end font-mono text-xs">
                  {event.time
                    ? formatTimeValue(event.time, formatter)
                    : translateEvent("noTime")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateEvent("location")}
                </dt>
                <dd className="text-end font-medium" dir="auto">
                  {event.location?.name ?? "—"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateEvent("status")}
                </dt>
                <dd className="text-end">
                  <Badge
                    variant="secondary"
                    className={
                      isOpen
                        ? "bg-info/10 text-info-text text-xs"
                        : "bg-muted text-muted-foreground text-xs"
                    }
                  >
                    {translate(`status.${event.status}`)}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateEvent("createdBy")}
                </dt>
                <dd className="text-end" dir="auto">
                  {event.createdBy?.name ?? "—"}
                </dd>
              </div>
              {formattedCreatedAt ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translateEvent("createdAt")}
                  </dt>
                  <dd className="text-end text-xs tabular-nums">
                    {formattedCreatedAt}
                  </dd>
                </div>
              ) : null}
              {event.notes ? (
                <div className="border-t pt-3">
                  <dt className="text-muted-foreground font-subtext tracking-label mb-1 text-xs font-bold uppercase">
                    {translateEvent("notes")}
                  </dt>
                  <dd className="whitespace-pre-wrap" dir="auto">
                    {event.notes}
                  </dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
              <Badge
                variant="secondary"
                className="bg-success/10 text-success-text text-xs tabular-nums"
              >
                {translateEvent("outcomes.PROMOTED")} {promotedCount}
              </Badge>
              <Badge
                variant="secondary"
                className="bg-info/10 text-info-text text-xs tabular-nums"
              >
                {translateEvent("outcomes.PENDING")} {pendingCount}
              </Badge>
              <Badge
                variant="secondary"
                className="bg-warning/10 text-warning-text text-xs tabular-nums"
              >
                {translateEvent("outcomes.ABSENT")} {absentCount}
              </Badge>
            </div>
          </SectionCard>

          <SectionCard title={translateEvent("invites.summaryTitle")}>
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-muted-foreground text-xs tabular-nums">
                {translateEvent("invites.summary", {
                  sent: inviteSentCount,
                  failed: inviteFailedCount,
                  notSent: Math.max(0, inviteNotSentCount),
                })}
              </p>
              <p className="text-muted-foreground text-xs">
                {translateEvent("invites.helper")}
              </p>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
