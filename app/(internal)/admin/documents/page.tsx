import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { FileCheck2, Plus, ShieldCheck, Power, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TableFrame } from "@/components/data-table-shell";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { listDocuments, listDocumentVersions } from "@/lib/db/agreements";
import {
  toggleAgreementDocumentAction,
  deleteAgreementDocumentAction,
} from "../actions";

import { AddDocumentForm } from "./agreement-doc-form";
import { DocumentEditorPanel } from "./document-editor-panel";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.documents");
  return { title: translate("metaTitle") };
}

export default async function AdminDocumentsPage() {
  const user = await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const canViewCompliance = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_VIEW,
  );
  const translate = await getTranslations("Admin.documents");
  const translateCommon = await getTranslations("Common");
  const formatter = await getFormatter();
  const documents = await listDocuments(false);
  const versionsPerDocument = await Promise.all(
    documents.map((document) => listDocumentVersions(document.id)),
  );
  const formatDate = (date: Date) =>
    formatter.dateTime(date, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={FileCheck2}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            {canViewCompliance ? (
              <Button asChild variant="outline" size="sm">
                <UiLink href="/compliance">
                  <ShieldCheck aria-hidden="true" className="size-4" />
                  {translate("complianceLink")}
                </UiLink>
              </Button>
            ) : null}
            <Button asChild size="sm">
              <UiLink href="#add-document">
                <Plus aria-hidden="true" className="size-4" />
                {translate("newDocument")}
              </UiLink>
            </Button>
          </>
        }
      />

      {documents.map((document, index) => {
        const versions = versionsPerDocument[index]!;
        const latestVersion = versions[0];
        return (
          <SectionCard
            key={document.id}
            header={
              <div className="border-border/60 flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    <span className="truncate" dir="auto">
                      {document.title}
                    </span>
                    <Badge variant="secondary">v{document.version}</Badge>
                    {document.enabled ? (
                      <Badge className="bg-success/10 text-success-text">
                        {translate("enabled")}
                      </Badge>
                    ) : (
                      <Badge variant="outline">{translate("disabled")}</Badge>
                    )}
                  </h2>
                  <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    {latestVersion ? (
                      <span>
                        {translate("lastUpdated", {
                          name: latestVersion.createdByName ?? "—",
                          date: formatDate(latestVersion.createdAt),
                        })}
                      </span>
                    ) : null}
                    <span className="tabular-nums">
                      {translate("signatureCount", {
                        count: document.signatureCount,
                      })}
                      {document.staleSignatureCount > 0
                        ? ` · ${translate("staleSignatureCount", {
                            count: document.staleSignatureCount,
                          })}`
                        : null}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={toggleAgreementDocumentAction}>
                    <input
                      type="hidden"
                      name="documentId"
                      value={document.id}
                    />
                    <input
                      type="hidden"
                      name="enabled"
                      value={document.enabled ? "off" : "on"}
                    />
                    <Button type="submit" variant="outline" size="sm">
                      <Power aria-hidden="true" className="size-4" />
                      {document.enabled
                        ? translate("disable")
                        : translate("enable")}
                    </Button>
                  </form>
                  <ConfirmDialog
                    title={translate("deleteTitle")}
                    description={
                      document.signatureCount > 0
                        ? translate("deleteDescriptionWithSignatures", {
                            title: document.title,
                            count: document.signatureCount,
                          })
                        : translate("deleteDescription", {
                            title: document.title,
                          })
                    }
                    formId={`delete-document-${document.id}`}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive-text"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      {translateCommon("delete")}
                    </Button>
                  </ConfirmDialog>
                  <form
                    id={`delete-document-${document.id}`}
                    action={deleteAgreementDocumentAction}
                  >
                    <input
                      type="hidden"
                      name="documentId"
                      value={document.id}
                    />
                  </form>
                </div>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <DocumentEditorPanel
                documentId={document.id}
                title={document.title}
                bodyMarkdown={document.bodyMarkdown}
                version={document.version}
                currentSignatureCount={document.currentSignatureCount}
              />

              <details className="text-sm">
                <summary className="text-muted-foreground cursor-pointer text-xs">
                  {translate("versionHistory", { count: versions.length })}
                </summary>
                <div className="mt-2">
                  <VersionHistoryTable
                    rows={versions.map((version) => ({
                      ...version,
                      createdLabel: formatDate(version.createdAt),
                    }))}
                  />
                </div>
              </details>
            </div>
          </SectionCard>
        );
      })}

      <div
        id="add-document"
        className="scroll-mt-[calc(var(--app-header-height)+1rem)]"
      >
        <SectionCard
          className="border-dashed"
          title={translate("addTitle")}
          description={translate("addDescription")}
        >
          <AddDocumentForm />
        </SectionCard>
      </div>
    </div>
  );
}

async function VersionHistoryTable({
  rows,
}: {
  rows: {
    id: string;
    version: number;
    title: string;
    createdLabel: string;
    createdByName: string | null;
    signatureCount: number;
  }[];
}) {
  const translate = await getTranslations("Admin.documents");
  return (
    <TableFrame embedded>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{translate("columns.version")}</TableHead>
            <TableHead>{translate("columns.title")}</TableHead>
            <TableHead>{translate("columns.created")}</TableHead>
            <TableHead>{translate("columns.savedBy")}</TableHead>
            <TableHead className="text-end">
              {translate("columns.signatures")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>v{row.version}</TableCell>
              <TableCell dir="auto">{row.title}</TableCell>
              <TableCell className="tabular-nums">{row.createdLabel}</TableCell>
              <TableCell className="text-muted-foreground">
                {row.createdByName ?? "—"}
              </TableCell>
              <TableCell className="text-end tabular-nums">
                {row.signatureCount}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
