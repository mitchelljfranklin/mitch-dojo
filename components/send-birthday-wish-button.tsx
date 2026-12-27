"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  sendBirthdayWishAction,
  type BirthdayWishState,
} from "@/lib/actions/reports";

export function SendBirthdayWishButton({
  studentId,
  studentName,
}: {
  studentId: string;
  studentName: string;
}) {
  const translate = useTranslations("Reports.wishes");
  const [state, formAction, isPending] = useActionState<
    BirthdayWishState,
    FormData
  >(sendBirthdayWishAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="studentId" value={studentId} />
      <SubmitButton
        type="submit"
        variant="outline"
        size="sm"
        pending={isPending}
        disabled={isPending}
        icon={<Send aria-hidden="true" className="size-4" />}
        aria-label={`${translate("button")} — ${studentName}`}
        title={translate("aria", { name: studentName })}
      >
        {translate("button")}
      </SubmitButton>
      {state && "error" in state ? (
        <p className="text-destructive-text text-xs" role="alert">
          {state.error}
        </p>
      ) : null}
    </ActionForm>
  );
}
