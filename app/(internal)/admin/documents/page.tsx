import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { FileCheck2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listDocuments, listDocumentVersions } from "@/lib/db/agreements";
import {
  toggleAgreementDocumentAction,
  deleteAgreementDocumentAction,
} from "../actions";

import { AgreementDocForm, AddDocumentForm } from "./agreement-doc-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.documents");
  return { title: translate("metaTitle") };
}

export default async function AdminDocumentsPage() {
  await requirePermission(PERMISSIONS.SETTINGS_MANAGE);
  const translate = await getTranslations("Admin.documents");
  const translateCommon = await getTranslations("Common");
  const documents = await listDocuments(false);
  const versionsPerDocument = await Promise.all(
    documents.map((document) => listDocumentVersions(document.id)),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={FileCheck2}
        title={translate("title")}
        description={translate("subtitle")}
      />

      {documents.map((document, index) => {
        const versions = versionsPerDocument[index]!;
        return (
          <SectionCard
            key={document.id}
            className={document.enabled ? "" : "opacity-60"}
            header={
              <div className="border-border/60 flex flex-row flex-wrap items-center justify-between gap-3 border-b px-6 py-4">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    <span className="truncate">{document.title}</span>
                    <Badge variant="secondary">v{document.version}</Badge>
                    {document.enabled ? null : (
                      <Badge variant="outline">{translate("disabled")}</Badge>
                    )}
                  </h2>
                  <p className="text-muted-foreground mt-0.5 text-sm">
                    {translate("signedBy", {
                      count: document.signatureCount,
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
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
                      {document.enabled
                        ? translate("disable")
                        : translate("enable")}
                    </Button>
                  </form>
                  <ConfirmDialog
                    title={translate("deleteTitle")}
                    description={translate("deleteDescription", {
                      title: document.title,
                    })}
                    formId={`delete-document-${document.id}`}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive-text"
                    >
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
              <AgreementDocForm
                documentId={document.id}
                title={document.title}
                bodyMarkdown={document.bodyMarkdown}
                version={document.version}
              />

              <details className="text-sm">
                <summary className="text-muted-foreground cursor-pointer text-xs">
                  {translate("versionHistory", { count: versions.length })}
                </summary>
                <div className="mt-2">
                  <Table rows={versions} />
                </div>
              </details>
            </div>
          </SectionCard>
        );
      })}

      <SectionCard
        className="border-dashed"
        title={translate("addTitle")}
        description={translate("addDescription")}
      >
        <AddDocumentForm />
      </SectionCard>
    </div>
  );
}

async function Table({
  rows,
}: {
  rows: {
    id: string;
    version: number;
    title: string;
    createdAt: Date;
    createdByName: string | null;
  }[];
}) {
  const translate = await getTranslations("Admin.documents");
  return (
    <div className="rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/40 text-muted-foreground border-b text-start text-xs">
            <th className="px-3 py-2 font-medium">
              {translate("columns.version")}
            </th>
            <th className="px-3 py-2 font-medium">
              {translate("columns.title")}
            </th>
            <th className="px-3 py-2 font-medium">
              {translate("columns.savedBy")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b last:border-b-0">
              <td className="px-3 py-2">v{row.version}</td>
              <td className="px-3 py-2">{row.title}</td>
              <td className="text-muted-foreground px-3 py-2">
                {row.createdByName ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
