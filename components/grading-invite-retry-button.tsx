"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  retryGradingInviteAction,
  type GradingActionState,
} from "@/lib/actions/gradings";

export function GradingInviteRetryButton({
  logId,
  studentName,
}: {
  logId: string;
  studentName: string;
}) {
  const translate = useTranslations("Belts.gradings.event.invites");
  const [state, formAction, isPending] = useActionState<
    GradingActionState,
    FormData
  >(retryGradingInviteAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="logId" value={logId} />
      <SubmitButton
        type="submit"
        size="sm"
        variant="outline"
        pending={isPending}
        disabled={isPending}
        icon={<RotateCcw aria-hidden="true" className="size-4" />}
        aria-label={translate("retryAria", { name: studentName })}
      >
        {translate("retry")}
      </SubmitButton>
      {state && "error" in state ? (
        <p className="text-destructive-text text-xs" role="alert">
          {state.error}
        </p>
      ) : null}
    </ActionForm>
  );
}
