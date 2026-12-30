"use client";

import { ActionForm } from "@/components/action-form";
import { localCalendarDateIso } from "@/lib/calendar-date";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Check, Plus, Save, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  addPastAttendanceAction,
  type PastAttendanceState,
} from "@/lib/actions/attendance";
import { ATTENDANCE_STATUSES } from "@/lib/schemas/attendance";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";

export type BackfillCourse = {
  id: string;
  name: string;
  locationName: string;
  isActive: boolean;
};

const initialState: PastAttendanceState = undefined;

const selectClassName =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none";

function PastAttendanceForm({
  studentId,
  courses,
  onClose,
}: {
  studentId: string;
  courses: BackfillCourse[];
  onClose: () => void;
}) {
  const translate = useTranslations("Attendance.past");
  const translateStatus = useTranslations("Attendance.status");
  const [state, formAction, isPending] = useActionState<
    PastAttendanceState,
    FormData
  >(addPastAttendanceAction, initialState);
  useActionFeedback(state);

  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="studentId" value={studentId} />
      <FormField
        label={translate("course")}
        htmlFor="backfill-course"
        helpText={courses.length === 0 ? translate("noCourses") : undefined}
      >
        <select
          id="backfill-course"
          name="courseId"
          required
          className={selectClassName}
        >
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.name} ({course.locationName})
              {course.isActive ? "" : translate("inactive")}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label={translate("date")} htmlFor="backfill-date">
        <Input
          id="backfill-date"
          name="date"
          type="date"
          required
          max={localCalendarDateIso()}
        />
      </FormField>
      <FormField label={translate("status")} htmlFor="backfill-status">
        <select
          id="backfill-status"
          name="status"
          defaultValue="PRESENT"
          className={selectClassName}
        >
          {ATTENDANCE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {translateStatus(status)}
            </option>
          ))}
        </select>
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {saved && state && "message" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message} {translate("savedHint")}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        {saved ? (
          <Button type="button" onClick={closeSheet}>
            <Check aria-hidden="true" className="size-4" />
            {translate("done")}
          </Button>
        ) : (
          <SubmitButton
            disabled={isPending}
            pending={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("saving") : translate("save")}
          </SubmitButton>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translate("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function PastAttendanceSheet({
  studentId,
  studentName,
  courses,
  canMark,
}: {
  studentId: string;
  studentName: string;
  courses: BackfillCourse[];
  canMark: boolean;
}) {
  const translate = useTranslations("Attendance.past");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();

  if (!canMark) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <Button
        type="button"
        size="sm"
        variant="outline"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden="true" className="size-4" />
        {translate("button")}
      </Button>

      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{translate("title")}</SheetTitle>
          <SheetDescription>
            {translate("description", { name: studentName })}
          </SheetDescription>
        </SheetHeader>
        <PastAttendanceForm
          key={open ? "open" : "closed"}
          studentId={studentId}
          courses={courses}
          onClose={close}
        />
      </SheetContent>
    </Sheet>
  );
}
