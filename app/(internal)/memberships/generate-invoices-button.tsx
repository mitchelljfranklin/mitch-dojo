"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Receipt } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  generateInvoicesNowAction,
  type MembershipActionState,
} from "@/lib/actions/memberships";

// Manual trigger for the same invoice generation the scheduler runs, so an
// admin doesn't have to wait for the next tick (and can see how many gated
// cycles were skipped for lack of attendance).
export function GenerateInvoicesButton() {
  const translate = useTranslations("Memberships");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(generateInvoicesNowAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction}>
      <SubmitButton
        type="submit"
        variant="outline"
        pending={isPending}
        disabled={isPending}
        icon={<Receipt aria-hidden="true" className="size-4" />}
      >
        {isPending
          ? translate("actions.generating")
          : translate("actions.generateNow")}
      </SubmitButton>
    </ActionForm>
  );
}
