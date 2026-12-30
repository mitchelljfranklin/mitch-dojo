import type { Metadata } from "next";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Circle,
  Database,
  HardDrive,
  HeartPulse,
  Mail,
  ScrollText,
  Settings,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requireAnyPermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  ADMIN_AREA_PERMISSIONS,
  canAccessAdminSection,
  findAdminSectionByHref,
  listAccessibleAdminGroups,
} from "@/lib/admin-nav";
import { buildSetupChecklist } from "@/lib/admin-home";
import { listAuditLogs } from "@/lib/db/audit";
import {
  getAuditActionLabel,
  getAuditEntityLabel,
  getAuditUserLabel,
} from "@/lib/audit-labels";
import { listDocuments } from "@/lib/db/agreements";
import { listVerificationTypes } from "@/lib/db/verifications";
import { listAdminLearningPages } from "@/lib/db/learning";
import {
  getAppearanceSettings,
  getCronSettings,
  getEmailSettings,
  getOrganizationSettings,
  getStorageSettingsView,
} from "@/lib/settings";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

import {
  AdminHomeDirectory,
  type AdminHomeDirectoryGroup,
} from "./admin-home-directory";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.home");
  return { title: translate("metaTitle") };
}

export default async function AdminIndexPage() {
  const user = await requireAnyPermission([...ADMIN_AREA_PERMISSIONS]);
  const translate = await getTranslations("Admin.home");
  const translateNav = await getTranslations("Nav.admin");
  const translateAudit = await getTranslations("Admin.audit");
  const formatter = await getFormatter();
  const permissions = user.permissions;
  const canAudit = hasPermission(permissions, PERMISSIONS.AUDIT_VIEW);
  const canSettings = hasPermission(permissions, PERMISSIONS.SETTINGS_MANAGE);
  const organization = await getOrganizationSettings();
  const learningEnabled = organization.learningEnabled;
  const accessibleGroups = listAccessibleAdminGroups(permissions, {
    learningEnabled,
  });
  if (accessibleGroups.length === 0) notFound();

  const [
    appearance,
    emailSettings,
    storageView,
    cronSettings,
    cronLastRunRow,
    verificationTypes,
    enabledDocuments,
    learningPages,
    auditResult,
    databaseOk,
  ] = await Promise.all([
    getAppearanceSettings(),
    getEmailSettings(),
    getStorageSettingsView(),
    getCronSettings(),
    prisma.appSetting.findUnique({ where: { key: "cron.lastRun" } }),
    listVerificationTypes(true),
    listDocuments(true),
    learningEnabled
      ? listAdminLearningPages()
      : Promise.resolve(
          [] as Awaited<ReturnType<typeof listAdminLearningPages>>,
        ),
    canAudit ? listAuditLogs({ page: 1, pageSize: 5 }) : Promise.resolve(null),
    prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
  ]);

  const smtpConfigured = emailSettings.smtpHost.trim().length > 0;
  const learningHomePublished = learningPages.some(
    (page) =>
      page.isHome && page.status === "PUBLISHED" && page.kind === "CONTENT",
  );

  const hintMap: Record<
    string,
    { text: string; tone: "ok" | "warn" | "muted" }
  > = {
    "/admin/general": { text: organization.name, tone: "muted" },
    "/admin/email": smtpConfigured
      ? { text: translate("hints.smtpConfigured"), tone: "ok" }
      : { text: translate("hints.smtpMissing"), tone: "warn" },
    "/admin/verifications": {
      text: translate("hints.verificationTypes", {
        count: verificationTypes.length,
      }),
      tone: verificationTypes.length > 0 ? "ok" : "warn",
    },
    "/admin/documents": {
      text: translate("hints.agreementDocs", {
        count: enabledDocuments.length,
      }),
      tone: enabledDocuments.length > 0 ? "ok" : "warn",
    },
    "/admin/learning": learningHomePublished
      ? { text: translate("hints.learningHomeSet"), tone: "ok" }
      : { text: translate("hints.learningHomeMissing"), tone: "warn" },
    "/admin/scheduling": cronSettings.internalSchedulerEnabled
      ? { text: translate("hints.schedulerOn"), tone: "ok" }
      : { text: translate("hints.schedulerOff"), tone: "warn" },
    "/admin/health": databaseOk
      ? { text: translate("hints.dbOk"), tone: "ok" }
      : { text: translate("hints.dbError"), tone: "warn" },
  };

  const groups: AdminHomeDirectoryGroup[] = accessibleGroups.map((group) => ({
    label: translateNav(`groups.${group.labelKey}`),
    sections: group.sections.map((section) => {
      const hint = hintMap[section.href];
      return {
        href: section.href,
        label: translateNav(`sections.${section.labelKey}`),
        hint: hint?.text,
        hintTone: hint?.tone,
        keywords: section.keywords,
      };
    }),
  }));

  const checklistItems = buildSetupChecklist({
    organizationName: organization.name,
    supportEmail: organization.supportEmail,
    bookingHeadline: appearance.bookingHeadline,
    bookingDescription: appearance.bookingDescription,
    enabledAgreementCount: enabledDocuments.length,
    smtpConfigured,
    activeVerificationTypeCount: verificationTypes.length,
    learningHomePublished,
    learningEnabled: organization.learningEnabled,
  }).filter((item) => hasPermission(permissions, item.permission));
  const checklistDone = checklistItems.filter((item) => item.done).length;

  let storageLabel = translate("health.providerLocal");
  let storageConfigured = true;
  if (storageView.provider === "s3") {
    storageLabel = translate("health.providerS3");
    storageConfigured = Boolean(
      storageView.s3Bucket &&
      storageView.s3Region &&
      storageView.s3AccessKeyId &&
      storageView.s3SecretConfigured,
    );
  } else if (storageView.provider === "azure") {
    storageLabel = translate("health.providerAzure");
    storageConfigured = Boolean(
      storageView.azureContainerName &&
      storageView.azureConnectionStringConfigured,
    );
  }

  const rawLastRun =
    cronLastRunRow && typeof cronLastRunRow.value === "string"
      ? cronLastRunRow.value
      : null;
  const lastRunDate = rawLastRun ? new Date(rawLastRun) : null;
  const lastRunLabel =
    lastRunDate && !Number.isNaN(lastRunDate.getTime())
      ? translate("health.lastRun", {
          time: formatter.dateTime(lastRunDate, {
            dateStyle: "medium",
            timeStyle: "short",
          }),
        })
      : translate("health.neverRun");

  const hasAuditAction = canAccessSection(permissions, "/admin/audit");
  const hasHealthAction = canAccessSection(permissions, "/admin/health");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Settings}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            {hasAuditAction ? (
              <Button asChild variant="outline">
                <NextLink href="/admin/audit">
                  <ScrollText aria-hidden="true" className="size-4" />
                  {translate("actions.audit")}
                </NextLink>
              </Button>
            ) : null}
            {hasHealthAction ? (
              <Button asChild variant="outline">
                <NextLink href="/admin/health">
                  <HeartPulse aria-hidden="true" className="size-4" />
                  {translate("actions.health")}
                </NextLink>
              </Button>
            ) : null}
          </>
        }
      />

      <AdminHomeDirectory groups={groups} />

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {checklistItems.length > 0 ? (
          <SectionCard
            title={translate("checklist.title")}
            description={translate("checklist.description")}
            actions={
              <Badge variant="secondary" className="tabular-nums">
                {translate("checklist.progress", {
                  done: checklistDone,
                  total: checklistItems.length,
                })}
              </Badge>
            }
          >
            <ul className="divide-border/60 divide-y">
              {checklistItems.map((item) => (
                <li key={item.id}>
                  <NextLink
                    href={item.href}
                    className="focus-visible:ring-ring/50 group flex items-start justify-between gap-3 rounded-md py-2.5 outline-none focus-visible:ring-2"
                  >
                    <span className="flex min-w-0 items-start gap-3">
                      {item.done ? (
                        <CheckCircle2
                          aria-hidden="true"
                          className="text-success-text mt-0.5 size-4 shrink-0"
                        />
                      ) : (
                        <Circle
                          aria-hidden="true"
                          className="text-muted-foreground mt-0.5 size-4 shrink-0"
                        />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">
                          {translate(`checklist.items.${item.id}`)}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {translate(`checklist.itemHints.${item.id}`)}
                        </span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-xs",
                          item.done &&
                            "bg-success/10 text-success-text border-transparent",
                        )}
                      >
                        {item.done
                          ? translate("checklist.done")
                          : translate("checklist.todo")}
                      </Badge>
                      <ChevronRight
                        aria-hidden="true"
                        className="text-muted-foreground size-4 rtl:rotate-180"
                      />
                    </span>
                  </NextLink>
                </li>
              ))}
            </ul>
          </SectionCard>
        ) : null}

        {canSettings ? (
          <SectionCard title={translate("health.title")}>
            <ul className="divide-border/60 divide-y text-sm">
              <li className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                <span className="flex min-w-0 items-center gap-2">
                  <Database
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  <span>{translate("health.database")}</span>
                </span>
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-xs",
                    databaseOk
                      ? "bg-success/10 text-success-text border-transparent"
                      : "bg-destructive/10 text-destructive-text border-transparent",
                  )}
                >
                  {databaseOk
                    ? translate("health.ok")
                    : translate("health.error")}
                </Badge>
              </li>
              <li className="flex items-start justify-between gap-3 py-2.5">
                <span className="flex min-w-0 items-center gap-2">
                  <HardDrive
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block">{translate("health.storage")}</span>
                    <span className="text-muted-foreground block text-xs">
                      {storageLabel}
                    </span>
                  </span>
                </span>
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-xs",
                    storageConfigured
                      ? "bg-success/10 text-success-text border-transparent"
                      : "bg-warning/10 text-warning-text border-transparent",
                  )}
                >
                  {storageConfigured
                    ? translate("health.configured")
                    : translate("health.storageIncomplete")}
                </Badge>
              </li>
              <li className="flex items-start justify-between gap-3 py-2.5">
                <span className="flex min-w-0 items-center gap-2">
                  <CalendarClock
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block">
                      {translate("health.scheduler")}
                    </span>
                    <span className="text-muted-foreground block text-xs tabular-nums">
                      {lastRunLabel}
                    </span>
                  </span>
                </span>
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-xs",
                    cronSettings.internalSchedulerEnabled
                      ? "bg-success/10 text-success-text border-transparent"
                      : "bg-muted text-muted-foreground border-transparent",
                  )}
                >
                  {cronSettings.internalSchedulerEnabled
                    ? translate("health.schedulerOn")
                    : translate("health.schedulerOff")}
                </Badge>
              </li>
              <li className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
                <span className="flex min-w-0 items-center gap-2">
                  <Mail
                    aria-hidden="true"
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  <span>{translate("health.email")}</span>
                </span>
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-xs",
                    smtpConfigured
                      ? "bg-success/10 text-success-text border-transparent"
                      : "bg-warning/10 text-warning-text border-transparent",
                  )}
                >
                  {smtpConfigured
                    ? translate("health.configured")
                    : translate("health.notConfigured")}
                </Badge>
              </li>
            </ul>
          </SectionCard>
        ) : null}

        {canAudit && auditResult ? (
          <SectionCard
            className={
              checklistItems.length > 0 && canSettings
                ? "lg:col-span-2"
                : undefined
            }
            title={translate("activity.title")}
            actions={
              <Button asChild variant="ghost" size="sm">
                <NextLink href="/admin/audit">
                  {translate("activity.view")}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 rtl:rotate-180"
                  />
                </NextLink>
              </Button>
            }
          >
            {auditResult.entries.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("activity.empty")}
              </p>
            ) : (
              <ul className="divide-border/60 divide-y">
                {auditResult.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium" dir="auto">
                        {getAuditActionLabel(entry.action, translateAudit)}
                      </span>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {formatter.relativeTime(entry.createdAt, new Date())}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      <span dir="auto">
                        {getAuditUserLabel(entry, translateAudit)}
                      </span>
                      {entry.entityName ||
                      entry.entityType ||
                      entry.entityId ? (
                        <>
                          {" · "}
                          <span dir="auto">
                            {getAuditEntityLabel(entry, translateAudit)}
                          </span>
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}

function canAccessSection(
  permissions: readonly string[],
  href: string,
): boolean {
  const section = findAdminSectionByHref(href);
  return section ? canAccessAdminSection(permissions, section) : false;
}
