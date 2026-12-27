"use client";

import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

export type PreviewStudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  ranks: { disciplineName: string; beltName: string | null }[];
};

export function PreviewStudentForm({
  students,
  selectedId,
}: {
  students: PreviewStudentOption[];
  selectedId: string;
}) {
  const translate = useTranslations("AdminLearning");
  const selected = students.find((student) => student.id === selectedId);
  const rankSummary = selected
    ? selected.ranks.length === 0
      ? translate("previewNoRanks")
      : selected.ranks
          .map(
            (rank) =>
              `${rank.disciplineName}: ${rank.beltName ?? translate("previewRankEnrolled")}`,
          )
          .join(" · ")
    : "";

  return (
    <form method="get" className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2">
        <FormField
          label={translate("previewStudent")}
          htmlFor="preview-student"
        >
          {(controlProps) => (
            <select
              {...controlProps}
              name="studentId"
              dir="auto"
              defaultValue={selectedId}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 max-w-48 rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
            >
              {students.map((student) => (
                <option key={student.id} value={student.id} dir="auto">
                  {student.firstName} {student.lastName}
                </option>
              ))}
            </select>
          )}
        </FormField>
        <Button type="submit" size="sm" variant="outline">
          <RefreshCw className="size-4" aria-hidden="true" />
          {translate("previewUpdate")}
        </Button>
      </div>
      {selected ? (
        <p className="text-muted-foreground text-xs" dir="auto">
          {translate("previewRankSummary", { summary: rankSummary })}
        </p>
      ) : null}
    </form>
  );
}
