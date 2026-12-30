import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ArrowLeft,
  Eye,
  History,
  MapPin,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { PrintButton } from "@/components/print-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { requirePermission } from "@/lib/auth";
import {
  deleteIncidentAction,
  setIncidentStatusAction,
} from "@/lib/actions/incidents";
import { AUDIT_ACTIONS, listAuditTrailForEntity } from "@/lib/db/audit";
import { getIncidentDetail, listIncidentFormOptions } from "@/lib/db/incidents";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  incidentHasTime,
  incidentTimeInputValue,
} from "@/lib/schemas/incident";
import { cn, incidentSeverityTintClass } from "@/lib/utils";

import { incidentStatusTintClass } from "../incident-tone";
import { CloseIncidentSheet } from "./close-incident-sheet";
import { IncidentEditForm } from "./incident-edit-form";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Incidents.detail");
  return { title: translate("metaTitle") };
}

type IncidentDetailPageProps = {
  params: Promise<{ incidentId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

const TIMELINE_LABEL_KEYS: Record<string, string> = {
  [AUDIT_ACTIONS.CREATE_INCIDENT]: "timeline.logged",
  [AUDIT_ACTIONS.UPDATE_INCIDENT]: "timeline.updated",
  [AUDIT_ACTIONS.CLOSE_INCIDENT]: "timeline.closed",
  [AUDIT_ACTIONS.REOPEN_INCIDENT]: "timeline.reopened",
  [AUDIT_ACTIONS.DELETE_INCIDENT]: "timeline.deleted",
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-sm whitespace-pre-wrap" dir="auto">
        {value}
      </span>
    </div>
  );
}

export default async function IncidentDetailPage({
  params,
  searchParams,
}: IncidentDetailPageProps) {
  const user = await requirePermission(PERMISSIONS.INCIDENTS_VIEW);
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.INCIDENTS_MANAGE,
  );
  const canViewStudents = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const { incidentId } = await params;
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Incidents.detail");
  const translateIncidents = await getTranslations("Incidents");
  const formatter = await getFormatter();
  const formatDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const formatTime = (value: Date) =>
    formatter.dateTime(value, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    });
  const formatTimestamp = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  const formatTimelineTimestamp = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });

  const [incident, auditTrail] = await Promise.all([
    getIncidentDetail(incidentId),
    listAuditTrailForEntity("Incident", incidentId),
  ]);
  if (!incident) notFound();
  const options = canManage
    ? await listIncidentFormOptions({
        studentId: incident.studentId,
        locationId: incident.locationId,
      })
    : null;
  const isEditing = canManage && Boolean(options) && query.edit === "1";
  const occurredLabel = incidentHasTime(incident.occurredAt)
    ? `${formatDate(incident.occurredAt)} · ${formatTime(incident.occurredAt)}`
    : formatDate(incident.occurredAt);
  const closingEntry = [...auditTrail]
    .reverse()
    .find((entry) => entry.action === AUDIT_ACTIONS.CLOSE_INCIDENT);
  const closedByName = closingEntry?.userName ?? null;
  const baseHref = `/incidents/${incident.id}`;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateIncidents("title"), href: "/incidents" },
          { label: incident.title },
        ]}
      />
      <PageHeader
        icon={ShieldAlert}
        title={incident.title}
        description={[
          occurredLabel,
          incident.studentName,
          incident.locationName,
          incident.reportedByName
            ? translate("reportedBy", { name: incident.reportedByName })
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        meta={
          <>
            <Badge
              variant="secondary"
              className={cn(
                "text-xs",
                incidentSeverityTintClass(incident.severity),
              )}
            >
              {translateIncidents(`severity.${incident.severity}`)}
            </Badge>
            <Badge
              variant="secondary"
              className={cn(
                "text-xs",
                incidentStatusTintClass(incident.status),
              )}
            >
              {translateIncidents(`status.${incident.status}`)}
            </Badge>
            {incident.medicalAttentionRequired ? (
              <Badge
                variant="secondary"
                className="bg-destructive/10 text-destructive-text text-xs"
              >
                {translate("medicalAttentionBadge")}
              </Badge>
            ) : null}
          </>
        }
        actions={
          <>
            <Button asChild variant="ghost">
              <Link href="/incidents">
                <ArrowLeft
                  aria-hidden="true"
                  className="size-4 rtl:rotate-180"
                />
                {translate("back")}
              </Link>
            </Button>
            {canManage && options ? (
              <Button asChild variant="outline">
                <Link href={isEditing ? baseHref : `${baseHref}?edit=1`}>
                  {isEditing ? (
                    <Eye aria-hidden="true" className="size-4" />
                  ) : (
                    <Pencil aria-hidden="true" className="size-4" />
                  )}
                  {translate(isEditing ? "viewReport" : "edit")}
                </Link>
              </Button>
            ) : null}
            <PrintButton />
            {canManage ? (
              incident.status === "OPEN" ? (
                <CloseIncidentSheet
                  incidentId={incident.id}
                  incidentTitle={incident.title}
                />
              ) : (
                <form action={setIncidentStatusAction}>
                  <input type="hidden" name="incidentId" value={incident.id} />
                  <input type="hidden" name="status" value="OPEN" />
                  <SubmitButton
                    type="submit"
                    variant="outline"
                    icon={<RotateCcw aria-hidden="true" className="size-4" />}
                  >
                    {translate("reopen")}
                  </SubmitButton>
                </form>
              )
            ) : null}
            {canManage ? (
              <form action={deleteIncidentAction} id="delete-incident-form">
                <input type="hidden" name="incidentId" value={incident.id} />
                <ConfirmDialog
                  title={translate("deleteTitle")}
                  description={translate("deleteDescription")}
                  confirmLabel={translate("delete")}
                  formId="delete-incident-form"
                >
                  <Button type="button" variant="destructive">
                    <Trash2 aria-hidden="true" className="size-4" />
                    {translate("delete")}
                  </Button>
                </ConfirmDialog>
              </form>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {isEditing && options ? (
            <SectionCard title={translate("editTitle")}>
              <IncidentEditForm
                key={JSON.stringify([
                  incident.id,
                  incident.title,
                  incident.occurredAt,
                  incident.severity,
                  incident.description,
                  incident.injuryDescription,
                  incident.treatmentGiven,
                  incident.medicalAttentionRequired,
                  incident.actionsTaken,
                  incident.studentId,
                  incident.locationId,
                ])}
                incidentId={incident.id}
                title={incident.title}
                occurredAt={incident.occurredAt.toISOString().slice(0, 10)}
                occurredTime={incidentTimeInputValue(incident.occurredAt)}
                severity={incident.severity}
                description={incident.description}
                injuryDescription={incident.injuryDescription ?? ""}
                treatmentGiven={incident.treatmentGiven ?? ""}
                medicalAttentionRequired={incident.medicalAttentionRequired}
                actionsTaken={incident.actionsTaken ?? ""}
                studentId={incident.studentId ?? ""}
                locationId={incident.locationId ?? ""}
                students={options.students}
                locations={options.locations}
              />
            </SectionCard>
          ) : (
            <>
              <SectionCard title={translate("whatTitle")}>
                <p
                  className="text-sm break-words whitespace-pre-wrap"
                  dir="auto"
                >
                  {incident.description}
                </p>
              </SectionCard>

              <SectionCard title={translate("injuryBlockTitle")}>
                <div className="grid gap-4">
                  <DetailRow
                    label={translate("injury")}
                    value={
                      incident.injuryDescription ?? translate("notRecorded")
                    }
                  />
                  <DetailRow
                    label={translate("treatment")}
                    value={incident.treatmentGiven ?? translate("notRecorded")}
                  />
                  <DetailRow
                    label={translate("medical")}
                    value={
                      incident.medicalAttentionRequired
                        ? translate("yes")
                        : translate("no")
                    }
                  />
                  <DetailRow
                    label={translate("actions")}
                    value={incident.actionsTaken ?? translate("notRecorded")}
                  />
                </div>
              </SectionCard>

              {incident.status === "CLOSED" ? (
                <SectionCard
                  title={translate("closingNoteTitle")}
                  description={
                    incident.closedAt
                      ? translate("closedBy", {
                          name: closedByName ?? translate("timeline.system"),
                          date: formatTimestamp(incident.closedAt),
                        })
                      : undefined
                  }
                >
                  <p
                    className="text-sm break-words whitespace-pre-wrap"
                    dir="auto"
                  >
                    {incident.closingNote ?? translate("noClosingNote")}
                  </p>
                </SectionCard>
              ) : null}
            </>
          )}

          <SectionCard
            title={translate("timelineTitle")}
            description={translate("timelineDescription")}
          >
            {auditTrail.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("timeline.empty")}
              </p>
            ) : (
              <ol className="flex flex-col gap-4">
                {auditTrail.map((entry) => {
                  const labelKey = TIMELINE_LABEL_KEYS[entry.action];
                  const label = labelKey ? translate(labelKey) : entry.label;
                  return (
                    <li key={entry.id} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="bg-primary mt-1.5 size-2 shrink-0 rounded-full"
                      />
                      <div className="flex min-w-0 flex-col">
                        <span className="text-sm font-medium">{label}</span>
                        <span className="text-muted-foreground text-xs">
                          {entry.userName ?? translate("timeline.system")} ·{" "}
                          <span className="tabular-nums">
                            {formatTimelineTimestamp(entry.createdAt)}
                          </span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </SectionCard>
        </div>

        <aside className="flex flex-col gap-4">
          <SectionCard>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("occurred")}
                </dt>
                <dd className="text-end tabular-nums">{occurredLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateIncidents("table.severity")}
                </dt>
                <dd>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "text-xs",
                      incidentSeverityTintClass(incident.severity),
                    )}
                  >
                    {translateIncidents(`severity.${incident.severity}`)}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateIncidents("table.status")}
                </dt>
                <dd>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "text-xs",
                      incidentStatusTintClass(incident.status),
                    )}
                  >
                    {translateIncidents(`status.${incident.status}`)}
                  </Badge>
                </dd>
              </div>
              {incident.reportedByName ? (
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">
                    {translateIncidents("table.reportedBy")}
                  </dt>
                  <dd className="min-w-0" dir="auto">
                    {incident.reportedByName}
                  </dd>
                </div>
              ) : null}
              {incident.studentName ? (
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">
                    {translateIncidents("table.student")}
                  </dt>
                  <dd className="min-w-0" dir="auto">
                    {incident.studentId && canViewStudents ? (
                      <UiLink
                        href={`/students/${incident.studentId}`}
                        className="font-medium"
                      >
                        {incident.studentName}
                      </UiLink>
                    ) : (
                      incident.studentName
                    )}
                  </dd>
                </div>
              ) : null}
              {incident.locationName ? (
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">
                    {translateIncidents("table.location")}
                  </dt>
                  <dd className="flex min-w-0 items-start gap-1.5">
                    <MapPin
                      aria-hidden="true"
                      className="text-muted-foreground mt-0.5 size-3.5 shrink-0"
                    />
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span dir="auto">{incident.locationName}</span>
                      {incident.locationAddress ? (
                        <span
                          className="text-muted-foreground text-xs whitespace-pre-line"
                          dir="auto"
                        >
                          {incident.locationAddress}
                        </span>
                      ) : null}
                    </span>
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="text-muted-foreground border-border/60 mt-4 flex items-center gap-1.5 border-t pt-3 text-xs">
              <History aria-hidden="true" className="size-3.5 shrink-0" />
              {incident.closedAt
                ? translate("closed", {
                    date: formatTimestamp(incident.closedAt),
                  })
                : translate("auditHint")}
            </p>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
