"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  type MembershipActionState,
  importEnrollmentsAction,
} from "@/lib/actions/memberships";

export function EnrollmentImportForm() {
  const translate = useTranslations("Memberships.import");
  const [state, formAction, isPending] = useActionState<
    MembershipActionState,
    FormData
  >(importEnrollmentsAction, undefined);
  useActionFeedback(state);

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-3">
      <FormField label={translate("csvFile")} htmlFor="enrollment-import-file">
        <Input
          id="enrollment-import-file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className="cursor-pointer"
        />
      </FormField>
      <div>
        <Button type="submit" disabled={isPending}>
          <Upload aria-hidden="true" className="size-4" />
          {isPending ? translate("importing") : translate("submit")}
        </Button>
      </div>
    </form>
  );
}
