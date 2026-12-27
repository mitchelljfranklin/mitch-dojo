"use client";

import { ImportWizard } from "@/components/import-wizard";
import {
  commitEnrollmentsImportAction,
  previewEnrollmentsImportAction,
} from "@/lib/actions/memberships";
import { IMPORT_TEMPLATES, type ImportKind } from "@/lib/imports/review";

export function EnrollmentImportForm({
  otherImports,
}: {
  otherImports: ImportKind[];
}) {
  return (
    <ImportWizard
      previewAction={previewEnrollmentsImportAction}
      commitAction={commitEnrollmentsImportAction}
      sampleCsv={IMPORT_TEMPLATES.memberships}
      otherImports={otherImports}
    />
  );
}
