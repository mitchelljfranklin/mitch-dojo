"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  restoreLearningPageRevisionAction,
  type LearningActionState,
} from "@/lib/actions/learning";

export function RestoreLearningPageRevisionButton({
  pageId,
  revisionId,
  revision,
  createdAt,
}: {
  pageId: string;
  revisionId: string;
  revision: number;
  createdAt: string;
}) {
  const translate = useTranslations("AdminLearning.history");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(restoreLearningPageRevisionAction, undefined);
  useActionFeedback(state);
  useEffect(() => {
    if (state && "ok" in state) {
      window.dispatchEvent(new Event("learning-page-restored"));
    }
  }, [state]);
  const formId = `restore-learning-revision-${revisionId}`;

  return (
    <form id={formId} action={formAction}>
      <input type="hidden" name="pageId" value={pageId} />
      <input type="hidden" name="revisionId" value={revisionId} />
      <ConfirmDialog
        title={translate("restoreTitle", { revision })}
        description={translate("restoreDescription", {
          revision,
          date: createdAt,
        })}
        confirmLabel={translate("restoreConfirm")}
        formId={formId}
        confirmDisabled={isPending}
      >
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-xs"
          aria-label={translate("restoreAria", { revision })}
          disabled={isPending}
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          {isPending ? translate("restoring") : translate("restore")}
        </Button>
      </ConfirmDialog>
    </form>
  );
}
