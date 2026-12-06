"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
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
    <form action={formAction}>
      <input type="hidden" name="pageId" value={pageId} />
      <Button type="submit" size="sm" disabled={isPending}>
        {isPending
          ? translate("form.saving")
          : published
            ? translate("unpublish")
            : translate("publish")}
      </Button>
    </form>
  );
}
