import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { StatCard } from "@/components/stat-card";
import { CheckCircle2, Inbox, TriangleAlert, XCircle } from "lucide-react";

import { PageSkeleton } from "@/components/page-skeleton";
import { FlashToast } from "@/components/flash-toast";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getEmailLogSummary } from "@/lib/db/email-log";
import { getEmailLogRetention } from "@/lib/settings";

import { EmailLogContent } from "../email-log-content";
import { RetentionForm } from "../retention-form";
import { saveEmailLogRetentionSettings } from "../actions";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.emailLog");
  return { title: translate("metaTitle") };
}

export default async function AdminEmailLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.AUDIT_VIEW);
  const canRetry = hasPermission(user.permissions, PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.emailLog");
  const query = normalizeSearchParams(await searchParams);
  const [emailLogRetention, summary] = await Promise.all([
    getEmailLogRetention(),
    getEmailLogSummary(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      {query.emailError ? (
        <FlashToast variant="error" message={query.emailError} />
      ) : null}
      <PageHeader
        icon={Inbox}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label={translate("summary.failed24h")}
          value={summary.failedLast24h}
          note={translate("summary.failed24hNote")}
          tone="warning"
          icon={<TriangleAlert aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("summary.failedTotal")}
          value={summary.failedTotal}
          note={translate("summary.failedTotalNote")}
          tone="danger"
          icon={<XCircle aria-hidden="true" className="size-4" />}
        />
        <StatCard
          label={translate("summary.sentTotal")}
          value={summary.sentTotal}
          note={translate("summary.sentTotalNote")}
          tone="success"
          icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
        />
      </div>

      <SectionCard
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        {/* The log query is the slowest on this page — stream it so the
            shell renders immediately. */}
        <Suspense fallback={<PageSkeleton.Content height="h-72" />}>
          <EmailLogContent query={query} canRetry={canRetry} />
        </Suspense>
      </SectionCard>

      {canRetry ? (
        <SectionCard
          title={translate("retention.title")}
          description={translate("retention.description")}
        >
          <RetentionForm
            key={emailLogRetention}
            action={saveEmailLogRetentionSettings}
            fieldName="emailLogRetention"
            label={translate("retention.label")}
            help={translate("retention.help")}
            value={emailLogRetention}
          />
        </SectionCard>
      ) : null}
    </div>
  );
}
