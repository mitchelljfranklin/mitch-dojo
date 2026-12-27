"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  revokeLearnerInviteAction,
  type LearnerInviteState,
} from "@/lib/actions/learners";

export function RevokeLearnerInviteButton({ inviteId }: { inviteId: string }) {
  const translate = useTranslations("LearningInvite");
  const translateCommon = useTranslations("Common");
  const [state, formAction, isPending] = useActionState<
    LearnerInviteState,
    FormData
  >(revokeLearnerInviteAction, undefined);
  useActionFeedback(state);
  const formId = `revoke-invite-${inviteId}`;

  return (
    <form id={formId} action={formAction}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <ConfirmDialog
        title={translateCommon("removeConfirmTitle")}
        description={translateCommon("removeConfirmDescription")}
        confirmLabel={translate("revoke")}
        formId={formId}
      >
        <Button type="button" size="sm" variant="ghost" disabled={isPending}>
          <X aria-hidden="true" className="size-4" />
          {isPending ? translate("revoking") : translate("revoke")}
        </Button>
      </ConfirmDialog>
    </form>
  );
}
