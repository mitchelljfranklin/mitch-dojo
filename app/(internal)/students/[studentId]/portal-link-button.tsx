"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "lucide-react";

import { SubmitButton } from "@/components/ui/submit-button";
import {
  sendPortalLinkAction,
  type PortalLinkState,
} from "@/lib/actions/portal";
import { useActionFeedback } from "@/hooks/use-action-feedback";

type PortalLinkButtonProps = {
  studentId: string;
  studentName: string;
};

export function PortalLinkButton({
  studentId,
  studentName,
}: PortalLinkButtonProps) {
  const translate = useTranslations("Students.portalLink");
  const [state, formAction, isPending] = useActionState<
    PortalLinkState,
    FormData
  >(sendPortalLinkAction, undefined);
  useActionFeedback(state);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="studentId" value={studentId} />
      <SubmitButton
        pending={isPending}
        type="submit"
        variant="outline"
        disabled={isPending}
        icon={<Link aria-hidden="true" className="size-4" />}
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
      {state && "ok" in state && state.ok ? (
        <p
          className="text-success-text max-w-xs text-end text-xs"
          role="status"
        >
          {state.message}
        </p>
      ) : null}
      <span className="text-muted-foreground sr-only">
        {translate("sr", { name: studentName })}
      </span>
    </form>
  );
}
