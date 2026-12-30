import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { ScrollText } from "lucide-react";

import { AdminAccessTabs } from "@/components/admin-access-tabs";
import { PageSkeleton } from "@/components/page-skeleton";
import { buildAdminAccessTabs } from "@/lib/admin-access";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import {
  buildPageHref,
  firstQueryParam,
  getTotalPages,
  normalizeSearchParams,
  parseIdParam,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/query-params";
import { getAuditRetention, isLearningEnabled } from "@/lib/settings";
import { listStaffAccounts } from "@/lib/db/users";
import { listRoles } from "@/lib/db/roles";

import { AuditForm } from "../audit-form";
import { RetentionForm } from "../retention-form";
import { listAuditLogs, listAuditActions } from "@/lib/db/audit";
import { saveAuditRetentionSettings } from "../actions";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.audit");
  return { title: translate("metaTitle") };
}

type AdminAuditPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminAuditPage({
  searchParams,
}: AdminAuditPageProps) {
  const user = await requirePermission(PERMISSIONS.AUDIT_VIEW);
  const canManageSettings = hasPermission(
    user.permissions,
    PERMISSIONS.SETTINGS_MANAGE,
  );
  const translate = await getTranslations("Admin.audit");
  const translateTabs = await getTranslations("Admin.accessTabs");
  const translateRoles = await getTranslations("Admin.roles");
  const canViewUsers = hasPermission(
    user.permissions,
    PERMISSIONS.USERS_MANAGE,
  );
  const canViewRoles = hasPermission(
    user.permissions,
    PERMISSIONS.ROLES_MANAGE,
  );
  const auditRetention = await getAuditRetention();
  const query = normalizeSearchParams(await searchParams);
  const [staffAccounts, roles] = await Promise.all([
    listStaffAccounts(),
    canViewRoles ? listRoles() : Promise.resolve([]),
  ]);
  const users = staffAccounts.map((account) => ({
    id: account.id,
    name: account.name,
  }));
  const tabs = buildAdminAccessTabs({
    current: "audit",
    canViewUsers,
    canViewRoles,
    canViewAudit: true,
    labels: {
      users: translateTabs("staff"),
      roles: translateRoles("title"),
      audit: translate("title"),
    },
    counts: {
      ...(canViewUsers ? { users: staffAccounts.length } : {}),
      ...(canViewRoles ? { roles: roles.length } : {}),
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ScrollText}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <AdminAccessTabs label={translateTabs("aria")} items={tabs} />

      <SectionCard
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        {/* The audit query is the slowest on this page — stream it so the
            shell renders immediately. */}
        <Suspense fallback={<PageSkeleton.Content height="h-72" />}>
          <AuditContent query={query} users={users} />
        </Suspense>
      </SectionCard>

      {canManageSettings ? (
        <SectionCard
          title={translate("retention.title")}
          description={translate("retention.description")}
        >
          <RetentionForm
            key={auditRetention}
            action={saveAuditRetentionSettings}
            fieldName="auditRetention"
            label={translate("retention.label")}
            help={translate("retention.help")}
            value={auditRetention}
          />
        </SectionCard>
      ) : null}
    </div>
  );
}

// Streams the audit log separately so the heavy listAuditLogs query never
// blocks the page shell.
async function AuditContent({
  query,
  users,
}: {
  query: Record<string, string | undefined>;
  users: { id: string; name: string }[];
}) {
  const actions = listAuditActions();
  const requestedAction = firstQueryParam(query.action).trim();
  const action =
    requestedAction && actions.includes(requestedAction)
      ? requestedAction
      : undefined;
  const requestedUserId = parseIdParam(query.userId);
  const userId =
    requestedUserId && users.some((entry) => entry.id === requestedUserId)
      ? requestedUserId
      : undefined;
  const fromDate = firstQueryParam(query.fromDate) || undefined;
  const toDate = firstQueryParam(query.toDate) || undefined;
  const auditPageSize = firstQueryParam(query.auditPageSize);
  const pageSize = auditPageSize
    ? parsePageSizeParam(auditPageSize, 10)
    : undefined;
  const [auditLogs, learningEnabled] = await Promise.all([
    listAuditLogs({
      action,
      userId,
      fromDate,
      toDate,
      page: parsePageParam(query.auditPage),
      pageSize,
    }),
    isLearningEnabled(),
  ]);
  const totalPages = getTotalPages(auditLogs.totalCount, auditLogs.pageSize);
  if (auditLogs.page > totalPages) {
    redirect(buildPageHref("/admin/audit", query, totalPages, "auditPage"));
  }

  return (
    <AuditForm
      result={auditLogs}
      actions={actions}
      users={users}
      learningEnabled={learningEnabled}
    />
  );
}
