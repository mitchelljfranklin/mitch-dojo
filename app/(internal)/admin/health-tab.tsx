import { randomUUID } from "node:crypto";
import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

import { getFormatter, getTranslations } from "next-intl/server";
import {
  CheckCircle2,
  Database,
  HardDrive,
  HeartPulse,
  Lock,
  Mail,
  Timer,
  TriangleAlert,
  XCircle,
} from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Link as UiLink } from "@/components/ui/link";
import { getBuildInfo, getUptimeSeconds } from "@/lib/build-info";
import { env, isLoopbackUrl, resolveDatabaseProvider } from "@/lib/env";
import {
  buildSafeDiagnostics,
  evaluateHealth,
  type HealthCheckId,
  type HealthEvaluation,
  type HealthInputs,
  type HealthStatus,
} from "@/lib/health/checks";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { computeNextSchedulerRun, parseValidDate } from "@/lib/scheduling-info";
import {
  getCronSettings,
  getEmailSettings,
  getSsoSettings,
  getStorageSettingsView,
} from "@/lib/settings";
import { isSmtpConfigured } from "@/lib/settings/email-status";

import { HealthActions } from "./health-actions";

async function getDbStatus(): Promise<"ok" | "error"> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return "ok";
  } catch {
    return "error";
  }
}

type UptimeUnits = {
  days: string;
  hours: string;
  minutes: string;
  lessThanMinute: string;
};

function formatUptime(seconds: number, units: UptimeUnits): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${units.days}`);
  if (hours > 0) parts.push(`${hours}${units.hours}`);
  if (minutes > 0) parts.push(`${minutes}${units.minutes}`);
  return parts.length > 0 ? parts.join(" ") : units.lessThanMinute;
}

async function measureLocalStorage(): Promise<{
  files: number;
  bytes: number;
}> {
  const root = resolve(env.DATA_STORAGE_PATH);
  let files = 0;
  let bytes = 0;
  async function walk(directory: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isFile()) {
        try {
          const stats = await stat(path);
          files += 1;
          bytes += stats.size;
        } catch {
          // Ignore files removed during the walk.
        }
      }
    }
  }
  await walk(root);
  return { files, bytes };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const CHECK_ICONS: Record<HealthCheckId, typeof HeartPulse> = {
  application: HeartPulse,
  database: Database,
  storage: HardDrive,
  email: Mail,
  scheduler: Timer,
  auth: Lock,
};

async function StatusBadge({ status }: { status: HealthStatus }) {
  const translate = await getTranslations("Admin.health");
  if (status === "ok") {
    return (
      <Badge className="bg-success/10 text-success-text">
        <CheckCircle2 aria-hidden="true" className="size-3" />
        {translate("statusOk")}
      </Badge>
    );
  }
  if (status === "warning") {
    return (
      <Badge className="bg-warning/10 text-warning-text">
        <TriangleAlert aria-hidden="true" className="size-3" />
        {translate("statusWarning")}
      </Badge>
    );
  }
  return (
    <Badge className="bg-destructive/10 text-destructive-text">
      <XCircle aria-hidden="true" className="size-3" />
      {translate("statusError")}
    </Badge>
  );
}

export async function HealthTab({ permissions }: { permissions: string[] }) {
  const translate = await getTranslations("Admin.health");
  const formatter = await getFormatter();
  const build = getBuildInfo();
  const uptime = getUptimeSeconds();
  const memoryUsage = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
  const [
    dbStatus,
    storageSettings,
    emailSettings,
    cronSettings,
    ssoSettings,
    cronLastRunRow,
  ] = await Promise.all([
    getDbStatus(),
    getStorageSettingsView(),
    getEmailSettings(),
    getCronSettings(),
    getSsoSettings(),
    prisma.appSetting.findUnique({ where: { key: "cron.lastRun" } }),
  ]);
  const cronLastRun =
    cronLastRunRow && typeof cronLastRunRow.value === "string"
      ? cronLastRunRow.value
      : null;
  const timezone = process.env.TZ?.trim() || null;
  const databaseProvider = resolveDatabaseProvider(env.DATABASE_PROVIDER);

  let storageWritable = true;
  let storageFiles = 0;
  let storageBytes = 0;
  if (storageSettings.provider === "local") {
    try {
      const { getStorage } = await import("@/lib/storage");
      const storageInstance = await getStorage();
      const probeKey = `healthcheck/health-${randomUUID()}.txt`;
      const payload = Buffer.from("mitch-dojo health probe");
      await storageInstance.save(probeKey, payload);
      const readBack = Buffer.from(await storageInstance.read(probeKey));
      await storageInstance.delete(probeKey).catch(() => undefined);
      storageWritable = readBack.equals(payload);
    } catch {
      storageWritable = false;
    }
    const usage = await measureLocalStorage();
    storageFiles = usage.files;
    storageBytes = usage.bytes;
  }
  const storageConfigured =
    storageSettings.provider === "local"
      ? true
      : storageSettings.provider === "s3"
        ? Boolean(
            storageSettings.s3Bucket &&
            storageSettings.s3Region &&
            storageSettings.s3AccessKeyId &&
            storageSettings.s3SecretConfigured,
          )
        : Boolean(
            storageSettings.azureContainerName &&
            storageSettings.azureConnectionStringConfigured,
          );

  const smtpConfigured = isSmtpConfigured(emailSettings.smtpHost);
  const appUrlIsLoopback = isLoopbackUrl(env.APP_URL);
  const now = new Date();
  const inputs: HealthInputs = {
    databaseConnected: dbStatus === "ok",
    storageProvider: storageSettings.provider,
    storageConfigured,
    storageWritable,
    smtpConfigured,
    appUrlIsLoopback,
    schedulerEnabled: cronSettings.internalSchedulerEnabled,
    schedulerLastRun: cronLastRun,
    schedulerNow: now.toISOString(),
    timezone,
    authSecretPresent: Boolean(process.env.AUTH_SECRET?.trim()),
    appEncryptionKeyPresent: Boolean(process.env.APP_ENCRYPTION_KEY?.trim()),
    cronSecretPresent: Boolean(process.env.CRON_SECRET?.trim()),
    cronSecretStrong: (process.env.CRON_SECRET?.trim().length ?? 0) >= 32,
    ssoEnabled:
      ssoSettings.entraIdEnabled ||
      ssoSettings.googleEnabled ||
      ssoSettings.oidcEnabled,
  };
  const evaluation: HealthEvaluation = evaluateHealth(inputs);
  const diagnostics = buildSafeDiagnostics({
    version: build.version,
    commit: build.commit,
    buildTime: build.buildTime,
    appUrl: env.APP_URL,
    timezone,
    databaseProvider,
    storageProvider: storageSettings.provider,
    evaluation,
  });

  const canViewCommunications = permissions.includes(
    PERMISSIONS.COMMUNICATIONS_EDIT,
  );
  const canViewAudit = permissions.includes(PERMISSIONS.AUDIT_VIEW);

  const providerLabel =
    storageSettings.provider === "local"
      ? translate("providerLocal")
      : storageSettings.provider === "s3"
        ? translate("providerS3")
        : translate("providerAzure");
  const databaseLabel =
    databaseProvider === "pglite"
      ? translate("providerPglite")
      : translate("providerPostgres");
  const lastRunDate = parseValidDate(cronLastRun);
  const nextRun = computeNextSchedulerRun(
    cronLastRun,
    cronSettings.internalSchedulerEnabled,
  );
  const formatDateTime = (value: string | Date) => {
    const date = typeof value === "string" ? parseValidDate(value) : value;
    if (!date || Number.isNaN(date.getTime())) return "—";
    return formatter.dateTime(date, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };
  const summaryTitle =
    evaluation.overall === "ok"
      ? translate("summaryOk")
      : evaluation.errorCount > 0 && evaluation.warningCount > 0
        ? translate("summaryErrorsAndWarnings", {
            errors: evaluation.errorCount,
            warnings: evaluation.warningCount,
          })
        : evaluation.errorCount > 0
          ? translate("summaryErrors", { errors: evaluation.errorCount })
          : translate("summaryWarnings", { warnings: evaluation.warningCount });

  function detailLines(checkId: HealthCheckId): string[] {
    switch (checkId) {
      case "application":
        return [];
      case "database":
        return [
          inputs.databaseConnected
            ? translate("details.databaseConnected")
            : translate("details.databaseError"),
          databaseLabel,
        ];
      case "storage":
        if (storageSettings.provider === "local") {
          return [
            storageWritable
              ? translate("details.localWritable", {
                  files: storageFiles,
                  size: formatBytes(storageBytes),
                })
              : translate("details.localNotWritable"),
            providerLabel,
          ];
        }
        return [
          storageConfigured
            ? translate("details.cloudConfigured")
            : translate("details.cloudNotConfigured"),
          providerLabel,
        ];
      case "email": {
        const lines = [
          smtpConfigured
            ? translate("details.smtpConfigured")
            : translate("details.smtpNotConfigured"),
        ];
        if (appUrlIsLoopback) {
          lines.push(translate("details.loopbackAppUrl"));
        }
        return lines;
      }
      case "scheduler": {
        const lines: string[] = [];
        if (!inputs.schedulerEnabled) {
          lines.push(translate("details.schedulerDisabled"));
        } else if (!cronLastRun) {
          lines.push(translate("details.schedulerNeverRan"));
        } else if (
          !lastRunDate ||
          evaluation.checks.some(
            (check) =>
              check.id === "scheduler" && check.codes.includes("stale"),
          )
        ) {
          lines.push(translate("details.schedulerStale"));
        } else {
          lines.push(translate("details.schedulerRunning"));
        }
        lines.push(
          translate("details.lastRun", {
            when: lastRunDate
              ? formatDateTime(lastRunDate)
              : translate("details.smtpNever"),
          }),
        );
        lines.push(
          translate("details.nextRun", {
            when: nextRun
              ? formatDateTime(nextRun)
              : translate("details.smtpNever"),
          }),
        );
        if (!timezone) {
          lines.push(translate("details.timezoneUnset"));
        }
        return lines;
      }
      case "auth": {
        const lines: string[] = [];
        if (!inputs.authSecretPresent) {
          lines.push(translate("details.authSecretMissing"));
        }
        if (!inputs.appEncryptionKeyPresent) {
          lines.push(translate("details.encryptionKeyMissing"));
        }
        if (inputs.authSecretPresent && inputs.appEncryptionKeyPresent) {
          lines.push(translate("details.authSecretsPresent"));
        }
        if (!inputs.cronSecretPresent) {
          lines.push(translate("details.cronSecretMissing"));
        } else if (!inputs.cronSecretStrong) {
          lines.push(translate("details.cronSecretShort"));
        }
        lines.push(
          inputs.ssoEnabled
            ? translate("details.ssoEnabled")
            : translate("details.ssoDisabled"),
        );
        lines.push(translate("details.secretNote"));
        return lines;
      }
    }
  }

  function remediationLinks(
    checkId: HealthCheckId,
  ): { label: string; href: string }[] {
    switch (checkId) {
      case "storage":
        return [{ label: translate("pages.storage"), href: "/admin/storage" }];
      case "email": {
        const links = [
          { label: translate("pages.email"), href: "/admin/email" },
        ];
        if (canViewCommunications) {
          links.push({
            label: translate("pages.communication"),
            href: "/admin/communications",
          });
        }
        if (canViewAudit) {
          links.push({
            label: translate("pages.emailLog"),
            href: "/admin/email-log",
          });
        }
        return links;
      }
      case "scheduler":
        return [
          { label: translate("pages.scheduling"), href: "/admin/scheduling" },
        ];
      case "auth":
        return [{ label: translate("pages.signIn"), href: "/admin/sign-in" }];
      default:
        return [];
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <InfoCallout
        tone={evaluation.overall === "ok" ? "info" : "warning"}
        title={summaryTitle}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs tabular-nums" suppressHydrationWarning>
            {translate("checkedAt", { when: formatDateTime(now) })}
          </span>
          <HealthActions diagnostics={diagnostics} />
        </div>
      </InfoCallout>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="grid gap-4 md:grid-cols-2">
          {evaluation.checks.map((check) => {
            const Icon = CHECK_ICONS[check.id];
            const links = remediationLinks(check.id);
            const lines = detailLines(check.id);
            return (
              <SectionCard
                key={check.id}
                title={translate(`check.${check.id}`)}
                actions={<StatusBadge status={check.status} />}
              >
                <div className="flex flex-col gap-3 text-sm">
                  <div className="flex items-start gap-2">
                    <Icon
                      className="text-muted-foreground mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <ul className="text-muted-foreground flex flex-col gap-1 text-xs">
                      {lines.map((line, index) => (
                        <li key={`${check.id}-${index}`}>{line}</li>
                      ))}
                    </ul>
                  </div>
                  {check.id === "application" ? (
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                      <dt className="text-muted-foreground">
                        {translate("version")}
                      </dt>
                      <dd className="text-end font-mono tabular-nums">
                        {build.version}
                      </dd>
                      <dt className="text-muted-foreground">
                        {translate("commit")}
                      </dt>
                      <dd className="text-end font-mono">
                        {build.commit !== "unknown" ? build.commit : "—"}
                      </dd>
                      <dt className="text-muted-foreground">
                        {translate("buildTime")}
                      </dt>
                      <dd className="text-end tabular-nums">
                        {build.buildTime
                          ? formatDateTime(build.buildTime)
                          : "—"}
                      </dd>
                      <dt className="text-muted-foreground">
                        {translate("uptime")}
                      </dt>
                      <dd className="text-end tabular-nums">
                        {formatUptime(uptime, {
                          days: translate("uptimeUnits.days"),
                          hours: translate("uptimeUnits.hours"),
                          minutes: translate("uptimeUnits.minutes"),
                          lessThanMinute: translate(
                            "uptimeUnits.lessThanMinute",
                          ),
                        })}
                      </dd>
                      <dt className="text-muted-foreground">
                        {translate("memory")}
                      </dt>
                      <dd className="text-end tabular-nums">
                        {memoryUsage} MB
                      </dd>
                    </dl>
                  ) : null}
                  {links.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {links.map((link) => (
                        <UiLink
                          key={link.href}
                          href={link.href}
                          className="text-primary-text text-xs font-medium underline-offset-4 hover:underline"
                        >
                          {check.status === "ok"
                            ? translate("openPage", { page: link.label })
                            : translate("remediation", { page: link.label })}
                        </UiLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              </SectionCard>
            );
          })}
        </div>

        <aside className="min-w-0">
          <SectionCard title={translate("deploymentTitle")}>
            <dl className="grid gap-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">{translate("appUrl")}</dt>
                <dd className="text-end font-mono text-xs break-all">
                  {env.APP_URL}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("timezone")}
                </dt>
                <dd className="text-end text-xs">
                  {timezone ?? translate("timezoneUnset")}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("storageProvider")}
                </dt>
                <dd className="text-end text-xs">{providerLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("databaseProvider")}
                </dt>
                <dd className="text-end text-xs">{databaseLabel}</dd>
              </div>
              {databaseProvider === "pglite" ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translate("databaseDataDir")}
                  </dt>
                  <dd className="text-end font-mono text-xs break-all">
                    {env.DATABASE_DIR ?? "—"}
                  </dd>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translate("databaseDataDir")}
                  </dt>
                  <dd className="text-end text-xs">
                    {translate("databaseManaged")}
                  </dd>
                </div>
              )}
            </dl>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
