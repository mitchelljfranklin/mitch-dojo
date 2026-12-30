"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetPendingLock } from "@/hooks/use-sheet-pending";
import {
  sendHouseholdPortalLinkAction,
  type PortalLinkState,
} from "@/lib/actions/portal";

// State-fed (no revalidatePath) — toast + refresh via useActionFeedback.
export function SendPortalLinkButton({ householdId }: { householdId: string }) {
  const translate = useTranslations("Students.portalLink");
  const [state, formAction, isPending] = useActionState<
    PortalLinkState,
    FormData
  >(sendHouseholdPortalLinkAction, undefined);
  useActionFeedback(state);
  useSheetPendingLock(isPending);

  return (
    <form action={formAction}>
      <input type="hidden" name="householdId" value={householdId} />
      <SubmitButton
        pending={isPending}
        type="submit"
        size="sm"
        variant="outline"
        disabled={isPending}
        icon={<Send aria-hidden="true" className="size-4" />}
      >
        {isPending ? translate("sending") : translate("send")}
      </SubmitButton>
    </form>
  );
}
