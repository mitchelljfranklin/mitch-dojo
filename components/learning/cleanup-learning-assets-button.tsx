"use client";

import { useActionState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";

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
  savedMarkdown,
}: {
  pageId: string;
  count: number;
  savedMarkdown: string;
}) {
  const translate = useTranslations("AdminLearning");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(cleanupLearningAssetsAction, undefined);
  useActionFeedback(state);
  const formId = `cleanup-learning-assets-${pageId}`;
  const bodyInputRef = useRef<HTMLInputElement>(null);

  return (
    <form
      id={formId}
      action={formAction}
      onSubmit={() => {
        // Cleanup must see unsaved editor content, or it could delete an image
        // that was just inserted but not saved yet.
        const currentBody = document.querySelector<HTMLInputElement>(
          "input[data-learning-body-markdown]",
        )?.value;
        if (bodyInputRef.current) {
          bodyInputRef.current.value = currentBody ?? savedMarkdown;
        }
      }}
    >
      <input type="hidden" name="pageId" value={pageId} />
      <input
        ref={bodyInputRef}
        type="hidden"
        name="bodyMarkdown"
        defaultValue={savedMarkdown}
      />
      <ConfirmDialog
        title={translate("cleanupTitle")}
        description={translate("cleanupDescription", { count })}
        confirmLabel={translate("cleanup")}
        formId={formId}
      >
        <Button type="button" size="sm" variant="outline" disabled={isPending}>
          <Trash2 className="size-4" aria-hidden="true" />
          {translate("cleanupCount", { count })}
        </Button>
      </ConfirmDialog>
      {state && "error" in state ? (
        <p className="text-destructive-text mt-1 text-xs" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && "ok" in state && state.ok ? (
        <p className="text-success-text mt-1 text-xs" role="status">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
