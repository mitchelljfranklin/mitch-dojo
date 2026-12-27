import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { CalendarClock, Globe, ListChecks, Timer } from "lucide-react";

import { CopyLink } from "@/components/copy-link";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { Badge } from "@/components/ui/badge";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { env } from "@/lib/env";
import { PERMISSIONS } from "@/lib/permissions";
import { getCronSettings } from "@/lib/settings";
import { computeNextSchedulerRun } from "@/lib/scheduling-info";

import { SchedulingForm } from "../scheduling-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.scheduling");
  return { title: translate("metaTitle") };
}

const JOB_KEYS = [
  "sessions",
  "invoices",
  "reminders",
  "campaigns",
  "pruning",
  "orphan",
] as const;

export default async function AdminSchedulingPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.scheduling");
  const formatter = await getFormatter();
  const [cronLastRunRow, cronSettings] = await Promise.all([
    prisma.appSetting.findUnique({ where: { key: "cron.lastRun" } }),
    getCronSettings(),
  ]);
  const cronLastRun =
    cronLastRunRow && typeof cronLastRunRow.value === "string"
      ? cronLastRunRow.value
      : null;
  const lastRunDate = cronLastRun ? new Date(cronLastRun) : null;
  const nextRun = computeNextSchedulerRun(
    cronLastRun,
    cronSettings.internalSchedulerEnabled,
  );
  const timezone = process.env.TZ?.trim() ?? "";
  const endpointUrl = `${env.APP_URL}/api/cron/run`;
  const curlExample = `curl -H "x-cron-secret: $CRON_SECRET" ${endpointUrl}`;

  const formatDateTime = (date: Date) =>
    formatter.dateTime(date, {
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={CalendarClock}
        title={translate("title")}
        description={translate("subtitle")}
      />

      {timezone ? (
        <InfoCallout tone="info" title={translate("timezoneTitle")}>
          {translate("timezoneOk", { tz: timezone })}
        </InfoCallout>
      ) : (
        <InfoCallout tone="warning" title={translate("timezoneTitle")}>
          {translate("timezoneWarning")}
        </InfoCallout>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard title={translate("statusTitle")}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="border-border/60 flex flex-col gap-1 rounded-lg border p-3">
                <dt className="text-muted-foreground text-xs">
                  {translate("statusMode")}
                </dt>
                <dd className="font-medium">
                  <Badge
                    className={
                      cronSettings.internalSchedulerEnabled
                        ? "bg-success/10 text-success-text"
                        : "bg-muted text-muted-foreground"
                    }
                  >
                    {cronSettings.internalSchedulerEnabled
                      ? translate("statusModeInternal")
                      : translate("statusModeExternal")}
                  </Badge>
                </dd>
              </div>
              <div className="border-border/60 flex flex-col gap-1 rounded-lg border p-3">
                <dt className="text-muted-foreground text-xs">
                  {translate("statusInterval")}
                </dt>
                <dd className="font-medium tabular-nums">
                  {translate("statusIntervalValue")}
                </dd>
              </div>
              <div className="border-border/60 flex flex-col gap-1 rounded-lg border p-3">
                <dt className="text-muted-foreground text-xs">
                  {translate("statusLastRun")}
                </dt>
                <dd
                  className="font-medium tabular-nums"
                  suppressHydrationWarning
                >
                  {lastRunDate && !Number.isNaN(lastRunDate.getTime())
                    ? formatDateTime(lastRunDate)
                    : translate("statusNever")}
                </dd>
              </div>
              <div className="border-border/60 flex flex-col gap-1 rounded-lg border p-3">
                <dt className="text-muted-foreground text-xs">
                  {translate("statusNextRun")}
                </dt>
                <dd
                  className="font-medium tabular-nums"
                  suppressHydrationWarning
                >
                  {nextRun ? formatDateTime(nextRun) : translate("statusNever")}
                </dd>
                <p className="text-muted-foreground text-xs">
                  {translate("statusNextRunHint")}
                </p>
              </div>
            </dl>
          </SectionCard>

          <SettingsSection
            icon={Timer}
            title={translate("cardTitle")}
            description={translate("cardDescription")}
          >
            <SchedulingForm
              internalSchedulerEnabled={cronSettings.internalSchedulerEnabled}
            />
          </SettingsSection>

          <SectionCard
            title={translate("jobsTitle")}
            description={translate("jobsDescription")}
          >
            <ul className="flex list-disc flex-col gap-2 ps-4 text-sm">
              {JOB_KEYS.map((key) => (
                <li key={key}>{translate(`jobs.${key}`)}</li>
              ))}
            </ul>
          </SectionCard>
        </div>

        <aside className="min-w-0">
          <SectionCard
            title={translate("externalTitle")}
            description={translate("externalDescription")}
          >
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-medium">
                  {translate("externalEndpoint")}{" "}
                  <span className="text-muted-foreground text-xs font-normal">
                    · {translate("externalMethod")}
                  </span>
                </p>
                <CopyLink
                  value={endpointUrl}
                  ariaLabel={translate("externalEndpoint")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-medium">
                  {translate("externalCurl")}
                </p>
                <pre
                  className="bg-muted/40 border-border/60 overflow-x-auto rounded-lg border p-3 font-mono text-xs"
                  dir="ltr"
                >
                  {curlExample}
                </pre>
              </div>
              <p className="text-muted-foreground text-xs">
                {translate("externalSecurityNote")}
              </p>
              <div className="border-border/60 flex flex-col gap-1 border-t pt-4">
                <p className="text-sm font-medium">
                  {translate("externalRotateTitle")}
                </p>
                <p className="text-muted-foreground text-xs">
                  {translate("externalRotateBody")}
                </p>
              </div>
              <InfoCallout tone="neutral" icon={<Globe className="size-4" />}>
                {translate("externalLockNote")}
              </InfoCallout>
              <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <ListChecks className="size-3.5" aria-hidden="true" />
                {translate("jobsDescription")}
              </p>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
