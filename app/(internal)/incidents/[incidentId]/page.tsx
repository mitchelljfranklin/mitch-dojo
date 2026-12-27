import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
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
import { getIncidentDetail, listIncidentFormOptions } from "@/lib/db/incidents";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { incidentTimeInputValue } from "@/lib/schemas/incident";
import { cn, incidentSeverityTintClass } from "@/lib/utils";

import { incidentStatusTintClass } from "../incident-tone";
import { IncidentEditForm } from "./incident-edit-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Incidents.detail");
  return { title: translate("metaTitle") };
}

type IncidentDetailPageProps = {
  params: Promise<{ incidentId: string }>;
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
}: IncidentDetailPageProps) {
  const user = await requirePermission(PERMISSIONS.INCIDENTS_VIEW);
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.INCIDENTS_MANAGE,
  );
  const { incidentId } = await params;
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
  const formatTimestamp = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const incident = await getIncidentDetail(incidentId);
  if (!incident) notFound();

  const options = canManage ? await listIncidentFormOptions() : null;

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
          formatDate(incident.occurredAt),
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
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/incidents">
                <ArrowLeft
                  aria-hidden="true"
                  className="size-4 rtl:rotate-180"
                />
                {translate("back")}
              </Link>
            </Button>
            {canManage ? (
              <form action={setIncidentStatusAction}>
                <input type="hidden" name="incidentId" value={incident.id} />
                <input
                  type="hidden"
                  name="status"
                  value={incident.status === "OPEN" ? "CLOSED" : "OPEN"}
                />
                <SubmitButton
                  type="submit"
                  variant="outline"
                  icon={
                    incident.status === "OPEN" ? (
                      <CheckCircle2 aria-hidden="true" className="size-4" />
                    ) : (
                      <RotateCcw aria-hidden="true" className="size-4" />
                    )
                  }
                >
                  {incident.status === "OPEN"
                    ? translate("close")
                    : translate("reopen")}
                </SubmitButton>
              </form>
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

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {canManage && options ? (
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
            <SectionCard title={translate("reportTitle")}>
              <div className="grid gap-4">
                <DetailRow
                  label={translate("what")}
                  value={incident.description}
                />
                {incident.injuryDescription ? (
                  <DetailRow
                    label={translate("injury")}
                    value={incident.injuryDescription}
                  />
                ) : null}
                {incident.treatmentGiven ? (
                  <DetailRow
                    label={translate("treatment")}
                    value={incident.treatmentGiven}
                  />
                ) : null}
                <DetailRow
                  label={translate("medical")}
                  value={
                    incident.medicalAttentionRequired
                      ? translate("yes")
                      : translate("no")
                  }
                />
                {incident.actionsTaken ? (
                  <DetailRow
                    label={translate("actions")}
                    value={incident.actionsTaken}
                  />
                ) : null}
              </div>
            </SectionCard>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <SectionCard>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateIncidents("table.date")}
                </dt>
                <dd className="tabular-nums">
                  {formatDate(incident.occurredAt)}
                </dd>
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
              {incident.studentName ? (
                <div className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">
                    {translateIncidents("table.student")}
                  </dt>
                  <dd className="min-w-0" dir="auto">
                    {incident.studentId ? (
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
                  <dd className="min-w-0" dir="auto">
                    {incident.locationName}
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="text-muted-foreground border-border/60 mt-4 border-t pt-3 text-xs">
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
