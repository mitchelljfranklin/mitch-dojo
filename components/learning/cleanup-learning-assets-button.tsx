"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  cleanupLearningAssetsAction,
  type LearningActionState,
} from "@/lib/actions/learning";

export function CleanupLearningAssetsButton({
  pageId,
  count,
}: {
  pageId: string;
  count: number;
}) {
  const translate = useTranslations("AdminLearning");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(cleanupLearningAssetsAction, undefined);
  useActionFeedback(state);
  const formId = `cleanup-learning-assets-${pageId}`;

  return (
    <form id={formId} action={formAction}>
      <input type="hidden" name="pageId" value={pageId} />
      <ConfirmDialog
        title={translate("cleanupTitle")}
        description={translate("cleanupDescription", { count })}
        confirmLabel={translate("cleanup")}
        formId={formId}
      >
        <Button type="button" size="sm" variant="outline" disabled={isPending}>
          {translate("cleanupCount", { count })}
        </Button>
      </ConfirmDialog>
    </form>
  );
}
