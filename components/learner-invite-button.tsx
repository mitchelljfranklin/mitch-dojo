"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { UserPlus } from "lucide-react";

import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  sendLearnerInviteAction,
  type LearnerInviteState,
} from "@/lib/actions/learners";

type LearnerInviteButtonProps = {
  studentId?: string;
  householdId?: string;
};

export function LearnerInviteButton({
  studentId,
  householdId,
}: LearnerInviteButtonProps) {
  const translate = useTranslations("LearningInvite");
  const [state, formAction, isPending] = useActionState<
    LearnerInviteState,
    FormData
  >(sendLearnerInviteAction, undefined);
  useActionFeedback(state);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      {studentId ? (
        <input type="hidden" name="studentId" value={studentId} />
      ) : (
        <input type="hidden" name="householdId" value={householdId} />
      )}
      <SubmitButton
        pending={isPending}
        type="submit"
        variant="outline"
        disabled={isPending}
        icon={<UserPlus aria-hidden="true" className="size-4" />}
      >
        {isPending ? translate("sending") : translate("send")}
      </SubmitButton>
      {state && "error" in state ? (
        <p
          className="text-destructive-text max-w-xs text-end text-xs"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
