"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Save, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { WEEKDAY_ORDER } from "@/lib/schemas/course";

export type CourseFormValues = {
  id?: string;
  name: string;
  description: string | null;
  locationId: string;
  disciplineId: string;
  trainerId: string | null;
  isActive: boolean;
  trainingTimes: {
    weekday: number;
    startTime: string;
    endTime: string;
    trialBookable: boolean;
    capacity: number | null;
  }[];
};

export type CourseFormState =
  | { error: string; fieldErrors?: Record<string, string> }
  | { ok: true; message: string }
  | undefined;

type CourseFormAction = (
  state: CourseFormState,
  formData: FormData,
) => Promise<CourseFormState>;

type CourseFormProps = {
  action: CourseFormAction;
  values?: CourseFormValues;
  locations: { id: string; name: string; isActive: boolean }[];
  disciplines: { id: string; name: string; isActive: boolean }[];
  trainers: { id: string; name: string }[];
  submitLabel: string;
  courseId?: string;
  defaultLocationId?: string;
  defaultWeekday?: number;
};

type SlotRow = {
  weekday: number;
  startTime: string;
  endTime: string;
  trialBookable: boolean;
  capacity: number | null;
};

const initialSlot: SlotRow = {
  weekday: 1,
  startTime: "18:00",
  endTime: "19:00",
  trialBookable: true,
  capacity: null,
};

// Keying the inner form on a fingerprint of the server data remounts it when
// a refresh delivers changed values (e.g. right after a successful save), so
// uncontrolled checkboxes and selects show the saved state. Failed saves
// never trigger a refresh, keeping in-progress edits intact.
export function CourseForm(props: CourseFormProps) {
  const fingerprint = JSON.stringify([
    props.values,
    props.locations,
    props.disciplines,
    props.trainers,
    props.defaultLocationId,
    props.defaultWeekday,
  ]);
  return <CourseFormInner key={fingerprint} {...props} />;
}

function CourseFormInner({
  action,
  values,
  locations,
  disciplines,
  trainers,
  submitLabel,
  courseId,
  defaultLocationId,
  defaultWeekday,
}: CourseFormProps) {
  const translate = useTranslations("Classes.form");
  const translateClasses = useTranslations("Classes");
  const [state, formAction, isPending] = useActionState<
    CourseFormState,
    FormData
  >(action, undefined);
  useActionFeedback(state);

  const fieldErrors = state && "error" in state ? state.fieldErrors : undefined;
  const fieldError = (field: string) => fieldErrors?.[field];

  useEffect(() => {
    if (!state || !("error" in state) || !state.fieldErrors) return;
    const firstField = Object.keys(state.fieldErrors)[0];
    if (!firstField) return;
    const target =
      document.getElementById(firstField) ??
      document.querySelector<HTMLElement>(
        firstField === "trainingTimes"
          ? '[name="slotStartTime"]'
          : `[name="${firstField}"]`,
      );
    target?.focus();
  }, [state]);

  const [slots, setSlots] = useState<SlotRow[]>(
    values?.trainingTimes.length
      ? values.trainingTimes.map((slot) => ({
          ...slot,
          // Existing rows saved before the flag default to bookable.
          trialBookable: slot.trialBookable ?? true,
        }))
      : [
          {
            ...initialSlot,
            weekday:
              defaultWeekday !== undefined &&
              WEEKDAY_ORDER.includes(
                defaultWeekday as (typeof WEEKDAY_ORDER)[number],
              )
                ? defaultWeekday
                : initialSlot.weekday,
          },
        ],
  );

  function addSlot() {
    setSlots((previous) => [...previous, { ...initialSlot }]);
  }

  function removeSlot(index: number) {
    setSlots((previous) => previous.filter((_, i) => i !== index));
  }

  function updateSlot(index: number, patch: Partial<SlotRow>) {
    setSlots((previous) =>
      previous.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)),
    );
  }

  return (
    <ActionForm action={formAction} className="flex flex-col gap-6">
      {courseId ? (
        <input type="hidden" name="courseId" value={courseId} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={translate("name")}
          htmlFor="course-name"
          error={fieldError("name")}
        >
          <Input
            id="course-name"
            name="name"
            dir="auto"
            defaultValue={values?.name}
            required
            maxLength={80}
          />
        </FormField>
        <FormField
          label={translate("location")}
          htmlFor="course-location"
          helpText={translate("locationHint")}
          error={fieldError("locationId")}
        >
          {(controlProps) => (
            <Select
              name="locationId"
              defaultValue={values?.locationId ?? defaultLocationId ?? ""}
            >
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("chooseLocation")} />
              </SelectTrigger>
              <SelectContent>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                    {location.isActive ? null : translate("inactiveSuffix")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField
          label={translate("discipline")}
          htmlFor="course-discipline"
          helpText={translate("disciplineHint")}
          error={fieldError("disciplineId")}
        >
          {(controlProps) => (
            <Select
              name="disciplineId"
              defaultValue={values?.disciplineId ?? ""}
            >
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("chooseDiscipline")} />
              </SelectTrigger>
              <SelectContent>
                {disciplines.map((discipline) => (
                  <SelectItem key={discipline.id} value={discipline.id}>
                    {discipline.name}
                    {discipline.isActive ? null : translate("inactiveSuffix")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField label={translate("trainer")} htmlFor="course-trainer">
          {(controlProps) => (
            <Select name="trainerId" defaultValue={values?.trainerId ?? ""}>
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("noTrainer")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{translate("noTrainer")}</SelectItem>
                {trainers.map((trainer) => (
                  <SelectItem key={trainer.id} value={trainer.id}>
                    {trainer.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <label className="flex items-center gap-2 self-end text-sm">
          <Checkbox
            name="isActive"
            defaultChecked={values ? values.isActive : true}
          />
          {translate("active")}
        </label>
      </div>

      <FormField label={translate("description")} htmlFor="course-description">
        <Textarea
          id="course-description"
          name="description"
          dir="auto"
          rows={2}
          defaultValue={values?.description ?? ""}
        />
      </FormField>

      <div id="weekly-times" className="scroll-mt-24 border-t pt-4">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium">{translate("weeklyTimes")}</h3>
            <p className="text-muted-foreground text-xs">
              {translate("weeklyHint")}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={addSlot}>
            <Plus aria-hidden="true" className="size-4" />
            {translate("addSlot")}
          </Button>
        </div>
        <div className="flex flex-col gap-2">
          {slots.map((slot, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="slotWeekday" value={slot.weekday} />
              <select
                aria-label={translate("slotDay", { index: index + 1 })}
                value={slot.weekday}
                onChange={(event) =>
                  updateSlot(index, { weekday: Number(event.target.value) })
                }
                className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-36 rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none"
              >
                {WEEKDAY_ORDER.map((weekday) => (
                  <option key={weekday} value={weekday}>
                    {translateClasses(`weekdays.${weekday}`)}
                  </option>
                ))}
              </select>
              <Input
                aria-label={translate("slotStart", { index: index + 1 })}
                name="slotStartTime"
                type="time"
                value={slot.startTime}
                onChange={(event) =>
                  updateSlot(index, { startTime: event.target.value })
                }
                className="w-32"
                required
              />
              <span className="text-muted-foreground text-xs">
                {translate("to")}
              </span>
              <Input
                aria-label={translate("slotEnd", { index: index + 1 })}
                name="slotEndTime"
                type="time"
                value={slot.endTime}
                onChange={(event) =>
                  updateSlot(index, { endTime: event.target.value })
                }
                className="w-32"
                required
              />
              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="hidden"
                  name="slotTrialBookable"
                  value={slot.trialBookable ? "on" : "off"}
                />
                <Checkbox
                  aria-label={translate("slotTrial", { index: index + 1 })}
                  checked={slot.trialBookable}
                  onCheckedChange={(checked) =>
                    updateSlot(index, { trialBookable: checked === true })
                  }
                />
                {translate("trialBookable")}
              </label>
              <label className="flex items-center gap-1.5 text-xs">
                {translate("capacity")}
                <Input
                  aria-label={translate("slotCapacity", { index: index + 1 })}
                  name="slotCapacity"
                  type="number"
                  min={0}
                  placeholder="∞"
                  value={slot.capacity ?? ""}
                  onChange={(event) =>
                    updateSlot(index, {
                      capacity:
                        event.target.value === ""
                          ? null
                          : Math.max(0, Number(event.target.value)),
                    })
                  }
                  className="h-9 w-20"
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive-text"
                onClick={() => removeSlot(index)}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                {translate("remove")}
              </Button>
            </div>
          ))}
          {slots.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {translate("noSlots")}
            </p>
          ) : null}
        </div>
        {fieldError("trainingTimes") ? (
          <p className="text-destructive-text mt-2 text-xs" role="alert">
            {fieldError("trainingTimes")}
          </p>
        ) : null}
      </div>

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="border-border/60 flex items-center justify-end gap-3 border-t pt-4">
        <SubmitButton
          disabled={isPending}
          pending={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translate("saving") : submitLabel}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
