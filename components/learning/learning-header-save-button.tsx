"use client";

import { Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { useLearningEditorSaveState } from "@/components/learning/learning-editor-save-state";
import { Button } from "@/components/ui/button";

export function LearningHeaderSaveButton({ formId }: { formId: string }) {
  const translate = useTranslations("AdminLearning");
  const { pending } = useLearningEditorSaveState();
  return (
    <Button type="submit" size="sm" form={formId} disabled={pending}>
      <Save className="size-4" aria-hidden="true" />
      {pending ? translate("form.saving") : translate("form.save")}
    </Button>
  );
}
