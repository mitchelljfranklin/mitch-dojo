"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  type MembershipActionState,
  sendInvoiceReminderAction,
} from "@/lib/actions/memberships";

export function SendReminderButton({
  invoiceId,
  variant,
  size,
  className,
  fullWidth = false,
}: {
  invoiceId: string;
  variant?: React.ComponentProps<typeof SubmitButton>["variant"];
  size?: React.ComponentProps<typeof SubmitButton>["size"];
  className?: string;
  fullWidth?: boolean;
}) {
  const translate = useTranslations("Memberships.invoices");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(sendInvoiceReminderAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm
      action={formAction}
      className={fullWidth ? "w-full" : undefined}
    >
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <SubmitButton
        type="submit"
        variant={variant}
        size={size}
        className={className}
        pending={isPending}
        disabled={isPending}
        icon={<Send aria-hidden="true" className="size-4" />}
      >
        {translate("table.remind")}
      </SubmitButton>
    </ActionForm>
  );
}
