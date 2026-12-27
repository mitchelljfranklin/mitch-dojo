import { notFound } from "next/navigation";
import type { Metadata } from "next";
import NextLink from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, Mail, Megaphone, Send } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { InfoCallout } from "@/components/info-callout";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TableFrame } from "@/components/data-table-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getCampaignById, getCampaignDeliveryRows } from "@/lib/db/campaigns";
import { queueCampaignDraftAction } from "@/lib/actions/campaigns";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.campaigns.detail");
  return { title: translate("metaTitle") };
}

type CampaignDetailPageProps = {
  params: Promise<{ campaignId: string }>;
};

export default async function AdminCampaignDetailPage({
  params,
}: CampaignDetailPageProps) {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.campaigns");
  const translateDetail = await getTranslations("Admin.campaigns.detail");
  const formatter = await getFormatter();
  const { campaignId } = await params;
  const campaign = await getCampaignById(campaignId);
  if (!campaign) {
    notFound();
  }
  const isDraft = campaign.status === "DRAFT";
  const deliveryRows = isDraft
    ? []
    : await getCampaignDeliveryRows(campaign.id, campaign.recipients);

  const formatDateTime = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const statusLabel = (status: string) =>
    status === "SENT"
      ? translate("statuses.sent")
      : status === "SENDING"
        ? translate("statuses.sending")
        : status === "DRAFT"
          ? translate("statuses.draft")
          : translate("statuses.queued");

  const statusToneClass = (status: string) =>
    status === "SENT"
      ? "bg-success/10 text-success-text"
      : status === "SENDING"
        ? "bg-warning/10 text-warning-text"
        : status === "DRAFT"
          ? "bg-muted text-muted-foreground"
          : "bg-info/10 text-info-text";

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translate("title"), href: "/admin/campaigns" },
          { label: campaign.subject },
        ]}
      />
      <PageHeader
        icon={Megaphone}
        title={campaign.subject}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className={statusToneClass(campaign.status)}
            >
              {statusLabel(campaign.status)}
            </Badge>
            <span className="text-muted-foreground text-sm" dir="auto">
              {campaign.audienceLabel}
            </span>
          </div>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <NextLink href="/admin/campaigns">
                <ArrowLeft
                  aria-hidden="true"
                  className="size-4 rtl:rotate-180"
                />
                {translateDetail("back")}
              </NextLink>
            </Button>
            <Button asChild variant="outline">
              <NextLink href="/admin/email-log">
                <Mail aria-hidden="true" className="size-4" />
                {translate("links.emailLog")}
              </NextLink>
            </Button>
            {campaign.status === "DRAFT" ? (
              <form
                id={`queue-campaign-${campaign.id}`}
                action={queueCampaignDraftAction}
              >
                <input type="hidden" name="campaignId" value={campaign.id} />
                <ConfirmDialog
                  title={translateDetail("queueConfirmTitle")}
                  description={translateDetail("queueConfirmDescription", {
                    count: campaign.recipients.length,
                  })}
                  confirmLabel={translate("composer.queueDraft")}
                  variant="default"
                  formId={`queue-campaign-${campaign.id}`}
                >
                  <Button type="button">
                    <Send aria-hidden="true" className="size-4" />
                    {translate("composer.queueDraft")}
                  </Button>
                </ConfirmDialog>
              </form>
            ) : null}
          </>
        }
      />

      {isDraft ? (
        <InfoCallout tone="neutral">
          {translateDetail("draftNotice")}
        </InfoCallout>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <SectionCard
            title={translateDetail("message")}
            description={translateDetail("rawTokensNote")}
          >
            <p className="text-sm break-words whitespace-pre-wrap" dir="auto">
              {campaign.body}
            </p>
          </SectionCard>

          {isDraft ? (
            <SectionCard
              title={translateDetail("recipientsList")}
              description={translateDetail("draftRecipients")}
              flush
            >
              {campaign.recipients.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">
                  {translateDetail("noRecipients")}
                </p>
              ) : (
                <ul className="divide-border/60 divide-y">
                  {campaign.recipients.map((recipient) => (
                    <li
                      key={recipient.email}
                      className="px-6 py-2.5 font-mono text-xs break-all"
                      dir="auto"
                    >
                      {recipient.email}
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          ) : (
            <SectionCard title={translateDetail("delivery")} flush>
              {deliveryRows.length === 0 ? (
                <p className="text-muted-foreground p-6 text-sm">
                  {translateDetail("noDelivery")}
                </p>
              ) : (
                <TableFrame embedded>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          {translateDetail("columns.recipient")}
                        </TableHead>
                        <TableHead>
                          {translateDetail("columns.status")}
                        </TableHead>
                        <TableHead className="hidden md:table-cell">
                          {translateDetail("columns.sentAt")}
                        </TableHead>
                        <TableHead className="hidden lg:table-cell">
                          {translateDetail("columns.error")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {deliveryRows.map((row) => (
                        <TableRow key={row.email}>
                          <TableCell className="text-xs break-all" dir="auto">
                            {row.email}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={
                                row.status === "SENT"
                                  ? "bg-success/10 text-success-text"
                                  : row.status === "FAILED"
                                    ? "bg-destructive/10 text-destructive-text"
                                    : "bg-muted text-muted-foreground"
                              }
                            >
                              {translateDetail(`recipientStatus.${row.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground hidden text-xs tabular-nums md:table-cell">
                            {row.sentAt ? formatDateTime(row.sentAt) : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground hidden max-w-64 truncate text-xs lg:table-cell">
                            {row.errorMessage ?? ""}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableFrame>
              )}
            </SectionCard>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <SectionCard title={translateDetail("details")}>
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateDetail("status")}
                </dt>
                <dd>{statusLabel(campaign.status)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateDetail("audience")}
                </dt>
                <dd className="text-end" dir="auto">
                  {campaign.audienceLabel}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateDetail("recipients")}
                </dt>
                <dd className="tabular-nums">{campaign.recipientCount}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateDetail("createdBy")}
                </dt>
                <dd className="text-end" dir="auto">
                  {campaign.createdByName ?? translateDetail("unknownSender")}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translateDetail("createdAt")}
                </dt>
                <dd className="text-end tabular-nums">
                  {formatDateTime(campaign.createdAt)}
                </dd>
              </div>
              {campaign.sentAt ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {translateDetail("sentAt")}
                  </dt>
                  <dd className="text-end tabular-nums">
                    {formatDateTime(campaign.sentAt)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
