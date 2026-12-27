"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  deleteLearnerAccountAction,
  type LearnerInviteState,
} from "@/lib/actions/learners";

export function DeleteLearnerAccountButton({
  accountId,
  email,
}: {
  accountId: string;
  email: string;
}) {
  const translate = useTranslations("LearningInvite");
  const [state, formAction, isPending] = useActionState<
    LearnerInviteState,
    FormData
  >(deleteLearnerAccountAction, undefined);
  useActionFeedback(state);
  const formId = `delete-learner-account-${accountId}`;

  return (
    <form id={formId} action={formAction}>
      <input type="hidden" name="accountId" value={accountId} />
      <ConfirmDialog
        title={translate("deleteAccountTitle")}
        description={translate("deleteAccountDescription", { email })}
        confirmLabel={translate("deleteAccount")}
        formId={formId}
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-destructive-text h-7 px-2 text-xs"
          disabled={isPending}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          {translate("deleteAccount")}
        </Button>
      </ConfirmDialog>
    </form>
  );
}
