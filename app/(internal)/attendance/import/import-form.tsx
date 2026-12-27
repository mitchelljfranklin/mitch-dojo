"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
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

  return (
    <form action={formAction} className="flex flex-col gap-3">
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
        <Button type="submit" disabled={isPending}>
          {isPending ? translate("importing") : translate("submit")}
        </Button>
      </div>
    </form>
  );
}
