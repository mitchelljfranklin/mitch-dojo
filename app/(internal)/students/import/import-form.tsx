"use client";

import { ImportWizard } from "@/components/import-wizard";
import {
  commitStudentsImportAction,
  previewStudentsImportAction,
} from "@/lib/actions/students";
import { IMPORT_TEMPLATES, type ImportKind } from "@/lib/imports/review";

export function StudentImportForm({
  otherImports,
}: {
  otherImports: ImportKind[];
}) {
  return (
    <ImportWizard
      previewAction={previewStudentsImportAction}
      commitAction={commitStudentsImportAction}
      sampleCsv={IMPORT_TEMPLATES.students}
      otherImports={otherImports}
    />
  );
}
