"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  deleteLearningPageAction,
  type LearningActionState,
} from "@/lib/actions/learning";

export function DeleteLearningPageButton({
  pageId,
  title,
}: {
  pageId: string;
  title: string;
}) {
  const translate = useTranslations("AdminLearning");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(deleteLearningPageAction, undefined);
  const formId = `delete-learning-page-${pageId}`;

  return (
    <ActionForm id={formId} action={formAction}>
      <input type="hidden" name="pageId" value={pageId} />
      <ConfirmDialog
        title={translate("deleteTitle")}
        description={translate("deleteDescription", { title })}
        confirmLabel={translate("delete")}
        formId={formId}
      >
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={isPending}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {translate("delete")}
        </Button>
      </ConfirmDialog>
      {state && "error" in state ? (
        <p className="text-destructive-text mt-1 text-xs" role="alert">
          {state.error}
        </p>
      ) : null}
    </ActionForm>
  );
}
