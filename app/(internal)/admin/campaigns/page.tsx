import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Megaphone } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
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
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listCampaigns } from "@/lib/db/campaigns";
import { listAssignableLocations } from "@/lib/db/locations";
import { listDisciplines } from "@/lib/db/belts";
import { listCourseOptions } from "@/lib/db/courses";

import { CampaignComposer } from "./campaign-composer";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.campaigns");
  return { title: translate("metaTitle") };
}

export default async function AdminCampaignsPage() {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.campaigns");
  const formatter = await getFormatter();
  const [locations, disciplines, courses, campaigns] = await Promise.all([
    listAssignableLocations(),
    listDisciplines(),
    listCourseOptions(),
    listCampaigns(),
  ]);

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
        : "bg-info/10 text-info-text";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Megaphone}
        title={translate("title")}
        description={translate("subtitle")}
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaigns.map((campaign) => (
                  <TableRow key={campaign.id}>
                    <TableCell className="font-medium" dir="auto">
                      {campaign.subject}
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
                        {campaign.status === "SENT"
                          ? translate("statuses.sent")
                          : campaign.status === "SENDING"
                            ? translate("statuses.sending")
                            : translate("statuses.queued")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                      {formatQueuedDate(campaign.createdAt)}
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
