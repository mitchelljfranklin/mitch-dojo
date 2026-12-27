"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { ImportWizard } from "@/components/import-wizard";
import { FormField } from "@/components/ui/form-field";
import {
  commitBeltHistoryImportAction,
  previewBeltHistoryImportAction,
} from "@/lib/actions/belts";
import { IMPORT_TEMPLATES, type ImportKind } from "@/lib/imports/review";

export function BeltImportForm({
  disciplines,
  otherImports,
}: {
  disciplines: { id: string; name: string }[];
  otherImports: ImportKind[];
}) {
  const translate = useTranslations("Belts.import");
  const [disciplineId, setDisciplineId] = useState(disciplines[0]?.id ?? "");

  return (
    <ImportWizard
      previewAction={previewBeltHistoryImportAction}
      commitAction={commitBeltHistoryImportAction}
      sampleCsv={IMPORT_TEMPLATES.belts}
      otherImports={otherImports}
      extraFields={
        <FormField
          label={translate("discipline")}
          htmlFor="belt-import-discipline"
        >
          <select
            id="belt-import-discipline"
            name="disciplineId"
            required
            value={disciplineId}
            onChange={(event) => setDisciplineId(event.target.value)}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none"
          >
            {disciplines.map((discipline) => (
              <option key={discipline.id} value={discipline.id}>
                {discipline.name}
              </option>
            ))}
          </select>
        </FormField>
      }
    />
  );
}
