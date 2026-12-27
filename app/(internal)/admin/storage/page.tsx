import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { HardDrive } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { Badge } from "@/components/ui/badge";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { parseValidDate } from "@/lib/scheduling-info";
import {
  getFileSettings,
  getStorageSettingsView,
  getStorageTestResult,
} from "@/lib/settings";

import { FileSettingsForm } from "../file-settings-form";
import { StorageForm } from "../storage-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.storage");
  return { title: translate("metaTitle") };
}

export default async function AdminStoragePage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.storage");
  const translateForm = await getTranslations("Admin.storage.form");
  const formatter = await getFormatter();
  const [storageSettings, fileSettings, lastTest] = await Promise.all([
    getStorageSettingsView(),
    getFileSettings(),
    getStorageTestResult(),
  ]);

  const providerLabel =
    storageSettings.provider === "local"
      ? translateForm("localDisk")
      : storageSettings.provider === "s3"
        ? translateForm("s3")
        : translateForm("azure");
  const currentProviderTest =
    lastTest && lastTest.provider === storageSettings.provider
      ? lastTest
      : null;
  const testedAt = currentProviderTest
    ? parseValidDate(currentProviderTest.testedAt)
    : null;
  const lastTestForProvider =
    currentProviderTest && testedAt
      ? { ...currentProviderTest, testedAt }
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={HardDrive}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SettingsSection
            icon={HardDrive}
            title={translate("cardTitle")}
            description={translate("cardDescription")}
          >
            <StorageForm defaults={storageSettings} />
          </SettingsSection>

          <SettingsSection
            icon={HardDrive}
            title={translate("fileTitle")}
            description={translate("fileDescription")}
          >
            <FileSettingsForm
              maxUploadMb={fileSettings.maxUploadMb}
              allowedExtensions={fileSettings.allowedExtensions}
            />
          </SettingsSection>
        </div>

        <aside className="min-w-0">
          <SectionCard title={translate("statusTitle")}>
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {translate("statusProvider")}
                </span>
                <Badge variant="secondary">{providerLabel}</Badge>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground">
                  {translate("statusLastTest")}
                </span>
                {lastTestForProvider ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className={
                        lastTestForProvider.ok
                          ? "bg-success/10 text-success-text"
                          : "bg-destructive/10 text-destructive-text"
                      }
                    >
                      {lastTestForProvider.ok
                        ? translate("statusTestOk")
                        : translate("statusTestFailed")}
                    </Badge>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {formatter.dateTime(lastTestForProvider.testedAt, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  </div>
                ) : (
                  <span className="text-muted-foreground text-xs">
                    {translate("statusNeverTested")}
                  </span>
                )}
              </div>
              {storageSettings.provider === "local" ? (
                <p className="text-muted-foreground text-xs">
                  {translate("statusLocalPath")}
                </p>
              ) : null}
              <div className="border-border/60 flex flex-col gap-1 border-t pt-4">
                <p className="font-medium">{translate("statusSweepTitle")}</p>
                <p className="text-muted-foreground text-xs">
                  {translate("statusSweepBody")}
                </p>
              </div>
              <InfoCallout tone="warning">
                {translateForm("migrationNote")}
              </InfoCallout>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
