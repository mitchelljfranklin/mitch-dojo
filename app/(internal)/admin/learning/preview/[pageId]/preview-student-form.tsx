"use client";

import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

export function PreviewStudentForm({
  students,
  selectedId,
}: {
  students: { id: string; firstName: string; lastName: string }[];
  selectedId: string;
}) {
  const translate = useTranslations("AdminLearning");

  return (
    <form method="get" className="flex items-end gap-2">
      <FormField label={translate("previewStudent")} htmlFor="preview-student">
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
    </form>
  );
}
