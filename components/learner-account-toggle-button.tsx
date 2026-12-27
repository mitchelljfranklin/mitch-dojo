"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Ban, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  setLearnerAccountDisabledAction,
  type LearnerInviteState,
} from "@/lib/actions/learners";

export function LearnerAccountToggleButton({
  accountId,
  disabled,
}: {
  accountId: string;
  disabled: boolean;
}) {
  const translate = useTranslations("LearningInvite");
  const [state, formAction, isPending] = useActionState<
    LearnerInviteState,
    FormData
  >(setLearnerAccountDisabledAction, undefined);
  useActionFeedback(state);

  return (
    <form action={formAction}>
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="disabled" value={String(!disabled)} />
      <Button type="submit" size="sm" variant="ghost" disabled={isPending}>
        {disabled ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <Ban aria-hidden="true" className="size-4" />
        )}
        {isPending
          ? translate("saving")
          : disabled
            ? translate("enableAccount")
            : translate("disableAccount")}
      </Button>
    </form>
  );
}
