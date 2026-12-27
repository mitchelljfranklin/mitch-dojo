"use client";

import { Save } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function LearningHeaderSaveButton({ formId }: { formId: string }) {
  const translate = useTranslations("AdminLearning");
  return (
    <Button type="submit" size="sm" form={formId}>
      <Save className="size-4" aria-hidden="true" />
      {translate("form.save")}
    </Button>
  );
}
