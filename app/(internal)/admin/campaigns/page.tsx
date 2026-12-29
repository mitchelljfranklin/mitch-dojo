import type { Metadata } from "next";
import NextLink from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Eye, FileText, Mail, Megaphone, Send } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
import { FlashToast } from "@/components/flash-toast";
import { TableFrame } from "@/components/data-table-shell";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listCampaigns, previewCampaignAudience } from "@/lib/db/campaigns";
import { listAssignableLocations } from "@/lib/db/locations";
import { listDisciplines } from "@/lib/db/belts";
import { listCourseOptions } from "@/lib/db/courses";
import { getAppearanceSettings, getOrganizationSettings } from "@/lib/settings";
import { queueCampaignDraftAction } from "@/lib/actions/campaigns";

import { CampaignComposer } from "./campaign-composer";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.campaigns");
  return { title: translate("metaTitle") };
}

type AdminCampaignsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function AdminCampaignsPage({
  searchParams,
}: AdminCampaignsPageProps) {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.campaigns");
  const formatter = await getFormatter();
  const query = normalizeSearchParams(await searchParams);
  const [
    locations,
    disciplines,
    courses,
    campaigns,
    organization,
    appearance,
    initialPreview,
  ] = await Promise.all([
    listAssignableLocations(),
    listDisciplines(),
    listCourseOptions(),
    listCampaigns(),
    getOrganizationSettings(),
    getAppearanceSettings(),
    previewCampaignAudience("ALL", null),
  ]);

  const logoUrl = appearance.logoKey
    ? `/api/brand/logo?v=${encodeURIComponent(appearance.logoKey)}`
    : null;

  const formatQueuedDate = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const campaignAudienceLabel = (campaign: (typeof campaigns)[number]) => {
    const key = `audiences.${campaign.audienceType}`;
    if (!translate.has(key)) return campaign.audienceLabel;
    const base = translate(key);
    if (!campaign.audienceRefId) return base;
    const options =
      campaign.audienceType === "LOCATION"
        ? locations
        : campaign.audienceType === "DISCIPLINE"
          ? disciplines
          : campaign.audienceType === "COURSE"
            ? courses
            : [];
    const name = options.find(
      (option) => option.id === campaign.audienceRefId,
    )?.name;
    return name ? `${base} · ${name}` : base;
  };

  const statusToneClass = (status: string) =>
    status === "SENT"
      ? "bg-success/10 text-success-text"
      : status === "SENDING"
        ? "bg-warning/10 text-warning-text"
        : status === "DRAFT"
          ? "bg-muted text-muted-foreground"
          : "bg-info/10 text-info-text";

  const statusLabel = (status: string) =>
    status === "SENT"
      ? translate("statuses.sent")
      : status === "SENDING"
        ? translate("statuses.sending")
        : status === "DRAFT"
          ? translate("statuses.draft")
          : translate("statuses.queued");

  return (
    <div className="flex flex-col gap-6">
      {query.campaignError ? (
        <FlashToast variant="error" message={query.campaignError} />
      ) : null}
      <PageHeader
        icon={Megaphone}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <NextLink href="/admin/templates">
                <FileText aria-hidden="true" className="size-4" />
                {translate("links.templates")}
              </NextLink>
            </Button>
            <Button asChild variant="outline">
              <NextLink href="/admin/email-log">
                <Mail aria-hidden="true" className="size-4" />
                {translate("links.emailLog")}
              </NextLink>
            </Button>
          </>
        }
      />

      <CampaignComposer
        locations={locations.map((location) => ({
          id: location.id,
          name: location.name,
        }))}
        disciplines={disciplines.map((discipline) => ({
          id: discipline.id,
          name: discipline.name,
        }))}
        courses={courses.map((course) => ({
          id: course.id,
          name: course.name,
        }))}
        schoolName={organization.name}
        logoUrl={logoUrl}
        defaultLocale={organization.defaultLocale}
        initialPreview={initialPreview}
      />

      <SectionCard
        flush
        title={translate("recentTitle")}
        description={translate("recentDescription")}
      >
        {campaigns.length === 0 ? (
          <div className="p-6">
            <EmptyState
              compact
              icon="email"
              title={translate("empty")}
              description={translate("recentDescription")}
            />
          </div>
        ) : (
          <TableFrame embedded>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{translate("columns.subject")}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {translate("columns.audience")}
                  </TableHead>
                  <TableHead className="hidden sm:table-cell">
                    {translate("columns.delivered")}
                  </TableHead>
                  <TableHead>{translate("columns.status")}</TableHead>
                  <TableHead className="hidden lg:table-cell">
                    {translate("columns.queued")}
                  </TableHead>
                  <TableHead className="text-end">
                    <span className="sr-only">
                      {translate("columns.actions")}
                    </span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((campaign) => (
                  <TableRow key={campaign.id}>
                    <TableCell className="font-medium" dir="auto">
                      <NextLink
                        href={`/admin/campaigns/${campaign.id}`}
                        className="hover:underline"
                      >
                        {campaign.subject}
                      </NextLink>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-sm md:table-cell">
                      {campaignAudienceLabel(campaign)}
                    </TableCell>
                    <TableCell className="hidden text-sm tabular-nums sm:table-cell">
                      {campaign.sentCount}/{campaign.recipientCount}
                      {campaign.failedCount > 0
                        ? ` · ${translate("failedCount", {
                            count: campaign.failedCount,
                          })}`
                        : ""}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={statusToneClass(campaign.status)}
                      >
                        {statusLabel(campaign.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                      {formatQueuedDate(campaign.createdAt)}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {campaign.status === "DRAFT" ? (
                          <form action={queueCampaignDraftAction}>
                            <input
                              type="hidden"
                              name="campaignId"
                              value={campaign.id}
                            />
                            <SubmitButton
                              type="submit"
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 text-xs"
                              icon={
                                <Send aria-hidden="true" className="size-4" />
                              }
                            >
                              {translate("composer.queueDraft")}
                            </SubmitButton>
                          </form>
                        ) : null}
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-xs"
                        >
                          <NextLink href={`/admin/campaigns/${campaign.id}`}>
                            <Eye aria-hidden="true" className="size-4" />
                            {translate("view")}
                          </NextLink>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        )}
      </SectionCard>
    </div>
  );
}
