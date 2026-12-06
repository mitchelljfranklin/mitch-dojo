"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  revokeLearnerInviteAction,
  type LearnerInviteState,
} from "@/lib/actions/learners";

export function RevokeLearnerInviteButton({ inviteId }: { inviteId: string }) {
  const translate = useTranslations("LearningInvite");
  const [state, formAction, isPending] = useActionState<
    LearnerInviteState,
    FormData
  >(revokeLearnerInviteAction, undefined);
  useActionFeedback(state);

  return (
    <form action={formAction}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <Button type="submit" size="sm" variant="ghost" disabled={isPending}>
        {isPending ? translate("revoking") : translate("revoke")}
      </Button>
    </form>
  );
}
