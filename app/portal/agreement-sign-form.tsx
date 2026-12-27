"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, PenLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { signPortalAgreementAction } from "./sign-action";

type PortalAgreementSignFormProps = {
  documentId: string;
  documentLabel: string;
  studentId: string;
};

type PortalSignState = { ok: boolean; message: string } | undefined;

// Digital signing: the member (or guardian) confirms they read the document
// and types their name. The portal token authorises the write. On success
// the form triggers a refresh so the status badges update without a manual
// reload.
export function PortalAgreementSignForm({
  documentId,
  documentLabel,
  studentId,
}: PortalAgreementSignFormProps) {
  const router = useRouter();
  const translate = useTranslations("Portal.sign");
  const [state, formAction, isPending] = useActionState<
    PortalSignState,
    FormData
  >(signPortalAgreementAction, undefined);

  useEffect(() => {
    if (state?.ok) {
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-3">
      <input type="hidden" name="documentId" value={documentId} />
      <input type="hidden" name="studentId" value={studentId} />
      <label className="flex items-start gap-2 text-sm">
        <Checkbox name="confirmed" required className="mt-0.5" />
        <span>{translate("confirmation")}</span>
      </label>
      <FormField
        label={translate("nameLabel")}
        htmlFor={`signer-${documentId}`}
      >
        <Input
          id={`signer-${documentId}`}
          name="signedByName"
          required
          maxLength={60}
          placeholder={translate("namePlaceholder")}
        />
      </FormField>
      {state && !state.ok ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.message}
        </p>
      ) : null}
      <div>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <PenLine className="size-4" aria-hidden="true" />
          )}
          {isPending
            ? translate("submitting")
            : translate("submit", { document: documentLabel })}
        </Button>
      </div>
    </form>
  );
}
