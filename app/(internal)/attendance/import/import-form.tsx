"use client";

import { ActionForm } from "@/components/action-form";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { Upload } from "lucide-react";

import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  importAttendanceAction,
  type AttendanceImportState,
} from "@/lib/actions/attendance";
import { useActionFeedback } from "@/hooks/use-action-feedback";

export function AttendanceImportForm() {
  const translate = useTranslations("Attendance.import");
  const [state, formAction, isPending] = useActionState<
    AttendanceImportState,
    FormData
  >(importAttendanceAction, undefined);
  useActionFeedback(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state && "ok" in state && state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <ActionForm
      ref={formRef}
      action={formAction}
      className="flex flex-col gap-3"
    >
      <FormField label={translate("csvFile")} htmlFor="attendance-import-file">
        <Input
          id="attendance-import-file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className="cursor-pointer"
        />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && "ok" in state && state.ok ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div>
        <SubmitButton
          pending={isPending}
          disabled={isPending}
          icon={<Upload aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("importing") : translate("submit")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
