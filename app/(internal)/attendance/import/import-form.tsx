"use client";

import { ImportWizard } from "@/components/import-wizard";
import {
  commitAttendanceImportAction,
  previewAttendanceImportAction,
} from "@/lib/actions/attendance";
import { IMPORT_TEMPLATES, type ImportKind } from "@/lib/imports/review";

export function AttendanceImportForm({
  otherImports,
}: {
  otherImports: ImportKind[];
}) {
  return (
    <ImportWizard
      previewAction={previewAttendanceImportAction}
      commitAction={commitAttendanceImportAction}
      sampleCsv={IMPORT_TEMPLATES.attendance}
      otherImports={otherImports}
    />
  );
}
