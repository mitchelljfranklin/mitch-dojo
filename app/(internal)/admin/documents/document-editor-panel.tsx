"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, Pencil } from "lucide-react";

import { MarkdownContent } from "@/components/markdown-content";
import { Button } from "@/components/ui/button";

import { AgreementDocForm } from "./agreement-doc-form";

type DocumentEditorPanelProps = {
  documentId: string;
  title: string;
  bodyMarkdown: string;
  version: number;
  currentSignatureCount: number;
};

export function DocumentEditorPanel({
  documentId,
  title,
  bodyMarkdown,
  version,
  currentSignatureCount,
}: DocumentEditorPanelProps) {
  const translate = useTranslations("Admin.documents");
  const [editing, setEditing] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={editing}
          onClick={() => setEditing((previous) => !previous)}
        >
          {editing ? (
            <Eye aria-hidden="true" className="size-4" />
          ) : (
            <Pencil aria-hidden="true" className="size-4" />
          )}
          {editing
            ? translate("previewDocument")
            : translate("editDocument")}
        </Button>
      </div>
      {editing ? (
        <AgreementDocForm
          documentId={documentId}
          title={title}
          bodyMarkdown={bodyMarkdown}
          version={version}
          staleOnSaveCount={currentSignatureCount}
        />
      ) : (
        <MarkdownContent
          markdown={bodyMarkdown}
          className="border-border/60 rounded-lg border p-4"
        />
      )}
    </div>
  );
}
