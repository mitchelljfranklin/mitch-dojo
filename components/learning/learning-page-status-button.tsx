"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  publishLearningPageAction,
  unpublishLearningPageAction,
  type LearningActionState,
} from "@/lib/actions/learning";

export function LearningPageStatusButton({
  pageId,
  published,
}: {
  pageId: string;
  published: boolean;
}) {
  const translate = useTranslations("AdminLearning");
  const [state, formAction, isPending] = useActionState<
    LearningActionState,
    FormData
  >(
    published ? unpublishLearningPageAction : publishLearningPageAction,
    undefined,
  );
  useActionFeedback(state);

  return (
    <div className="flex flex-col gap-1">
      <ActionForm action={formAction}>
        <input type="hidden" name="pageId" value={pageId} />
        <SubmitButton
          type="submit"
          size="sm"
          pending={isPending}
          disabled={isPending}
          icon={
            published ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )
          }
        >
          {isPending
            ? translate("form.saving")
            : published
              ? translate("unpublish")
              : translate("publish")}
        </SubmitButton>
      </ActionForm>
      {state && "error" in state ? (
        <p className="text-destructive-text text-xs" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
