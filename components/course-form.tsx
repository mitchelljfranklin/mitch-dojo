"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CalendarDays,
  Copy,
  Plus,
  Save,
  Trash2,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import {
  DEFAULT_COURSE_SLOT,
  WEEKDAY_ORDER,
  findSlotTrainerConflicts,
  initialCourseSlots,
  type TrainerScheduleSlot,
} from "@/lib/schemas/course";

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
  cancelHref: string;
  existingSlots?: TrainerScheduleSlot[];
  rosterCounts?: Record<string, number>;
};

type SlotRow = {
  weekday: number;
  startTime: string;
  endTime: string;
  trialBookable: boolean;
  capacity: number | null;
};

const initialSlot: SlotRow = DEFAULT_COURSE_SLOT;

export function CourseForm(props: CourseFormProps) {
  const fingerprint = JSON.stringify([
    props.values,
    props.locations,
    props.disciplines,
    props.trainers,
    props.defaultLocationId,
    props.defaultWeekday,
    props.cancelHref,
    props.existingSlots,
    props.rosterCounts,
  ]);
  return <CourseFormFields key={fingerprint} {...props} />;
}

function CourseFormFields({
  action,
  values,
  locations,
  disciplines,
  trainers,
  submitLabel,
  courseId,
  defaultLocationId,
  defaultWeekday,
  cancelHref,
  existingSlots = [],
  rosterCounts = {},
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
    const fieldId: Record<string, string> = {
      name: "course-name",
      locationId: "course-location",
      disciplineId: "course-discipline",
      trainerId: "course-trainer",
    };
    const target =
      document.getElementById(fieldId[firstField] ?? firstField) ??
      document.querySelector<HTMLElement>(
        firstField === "trainingTimes"
          ? '[name="slotStartTime"]'
          : `[name="${firstField}"]`,
      );
    target?.focus();
  }, [state]);

  const [name, setName] = useState(values?.name ?? "");
  const [locationId, setLocationId] = useState(
    values?.locationId ?? defaultLocationId ?? "",
  );
  const [disciplineId, setDisciplineId] = useState(values?.disciplineId ?? "");
  const [trainerId, setTrainerId] = useState(values?.trainerId ?? "");
  const [isActive, setIsActive] = useState(values ? values.isActive : true);
  const [slots, setSlots] = useState<SlotRow[]>(() =>
    initialCourseSlots(values, defaultWeekday),
  );

  function addSlot() {
    setSlots((previous) => [...previous, { ...initialSlot }]);
  }

  function duplicateSlot(index: number) {
    setSlots((previous) => [
      ...previous.slice(0, index + 1),
      { ...previous[index]! },
      ...previous.slice(index + 1),
    ]);
  }

  function removeSlot(index: number) {
    setSlots((previous) => previous.filter((_, i) => i !== index));
  }

  function updateSlot(index: number, patch: Partial<SlotRow>) {
    setSlots((previous) =>
      previous.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)),
    );
  }

  const selectedLocation = locations.find(
    (location) => location.id === locationId,
  );
  const selectedDiscipline = disciplines.find(
    (discipline) => discipline.id === disciplineId,
  );
  const selectedTrainer = trainers.find((trainer) => trainer.id === trainerId);
  const rosterKey = `${locationId}|${disciplineId}`;
  const eligibleCount = rosterCounts[rosterKey] ?? 0;
  const activeTrainerId = trainerId || null;
  const slotConflicts = slots.map((slot) =>
    findSlotTrainerConflicts(slot, activeTrainerId, existingSlots, courseId),
  );
  const conflictCount = slotConflicts.filter(
    (conflicts) => conflicts.length > 0,
  ).length;
  const trialBookableSlots = slots.filter((slot) => slot.trialBookable);
  const trialCapacities = trialBookableSlots.map((slot) => slot.capacity);
  const singleCapacity =
    trialCapacities.length > 0 &&
    trialCapacities.every(
      (capacity) => capacity !== null && capacity === trialCapacities[0],
    )
      ? trialCapacities[0]
      : null;
  const hasMixedCapacities =
    trialCapacities.length > 0 &&
    trialCapacities.some((capacity) => capacity !== trialCapacities[0]);
  const unlimitedTrial =
    trialCapacities.length > 0 &&
    trialCapacities.every((capacity) => capacity === null);

  return (
    <ActionForm action={formAction} className="flex flex-col gap-4">
      {courseId ? (
        <input type="hidden" name="courseId" value={courseId} />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard title={translate("detailsTitle")}>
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
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={80}
                />
              </FormField>
              <FormField
                label={translate("statusLabel")}
                htmlFor="course-active"
              >
                {(controlProps) => (
                  <div className="flex h-9 items-center gap-2 rounded-md border px-3 text-sm">
                    <Checkbox
                      {...controlProps}
                      name="isActive"
                      checked={isActive}
                      onCheckedChange={(checked) =>
                        setIsActive(checked === true)
                      }
                    />
                    <span>
                      {isActive
                        ? translate("active")
                        : translate("inactiveSuffix").trim()}
                    </span>
                  </div>
                )}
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
                    value={locationId}
                    onValueChange={setLocationId}
                  >
                    <SelectTrigger {...controlProps}>
                      <SelectValue placeholder={translate("chooseLocation")} />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((location) => (
                        <SelectItem key={location.id} value={location.id}>
                          {location.name}
                          {location.isActive
                            ? null
                            : translate("inactiveSuffix")}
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
                    value={disciplineId}
                    onValueChange={setDisciplineId}
                  >
                    <SelectTrigger {...controlProps}>
                      <SelectValue
                        placeholder={translate("chooseDiscipline")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {disciplines.map((discipline) => (
                        <SelectItem key={discipline.id} value={discipline.id}>
                          {discipline.name}
                          {discipline.isActive
                            ? null
                            : translate("inactiveSuffix")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>
              <FormField label={translate("trainer")} htmlFor="course-trainer">
                {(controlProps) => (
                  <Select
                    name="trainerId"
                    value={trainerId}
                    onValueChange={setTrainerId}
                  >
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
              <FormField
                label={translate("description")}
                htmlFor="course-description"
                className="sm:col-span-2"
              >
                <Textarea
                  id="course-description"
                  name="description"
                  dir="auto"
                  rows={2}
                  defaultValue={values?.description ?? ""}
                />
              </FormField>
            </div>
          </SectionCard>

          <SectionCard
            id="weekly-times"
            title={translate("weeklySectionTitle")}
            description={translate("weeklyHint")}
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addSlot}
              >
                <Plus aria-hidden="true" className="size-4" />
                {translate("addSlot")}
              </Button>
            }
          >
            <div className="flex flex-col gap-3">
              {slots.map((slot, index) => {
                const invalidTimes =
                  slot.startTime &&
                  slot.endTime &&
                  slot.startTime >= slot.endTime;
                const conflicts = slotConflicts[index] ?? [];
                return (
                  <div
                    key={index}
                    className="flex flex-col gap-2 rounded-lg border p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="hidden"
                        name="slotWeekday"
                        value={slot.weekday}
                      />
                      <select
                        aria-label={translate("slotDay", { index: index + 1 })}
                        value={slot.weekday}
                        onChange={(event) =>
                          updateSlot(index, {
                            weekday: Number(event.target.value),
                          })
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
                        aria-label={translate("slotStart", {
                          index: index + 1,
                        })}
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
                        aria-label={translate("slotEnd", {
                          index: index + 1,
                        })}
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
                          aria-label={translate("slotTrial", {
                            index: index + 1,
                          })}
                          checked={slot.trialBookable}
                          onCheckedChange={(checked) =>
                            updateSlot(index, {
                              trialBookable: checked === true,
                            })
                          }
                        />
                        {translate("trialBookable")}
                      </label>
                      <label className="flex items-center gap-1.5 text-xs">
                        {translate("capacity")}
                        <Input
                          aria-label={translate("slotCapacity", {
                            index: index + 1,
                          })}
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
                      <div className="ms-auto flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={translate("slotDuplicate", {
                            index: index + 1,
                          })}
                          onClick={() => duplicateSlot(index)}
                        >
                          <Copy aria-hidden="true" className="size-4" />
                          {translate("duplicate")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive-text"
                          aria-label={translate("slotRemove", {
                            index: index + 1,
                          })}
                          onClick={() => removeSlot(index)}
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          {translate("remove")}
                        </Button>
                      </div>
                    </div>
                    {invalidTimes ? (
                      <p
                        className="text-warning-text flex items-center gap-1.5 text-xs"
                        role="alert"
                      >
                        <TriangleAlert
                          aria-hidden="true"
                          className="size-3.5"
                        />
                        {translate("slotStartBeforeEnd")}
                      </p>
                    ) : null}
                    {conflicts.map((conflict) => (
                      <p
                        key={`${conflict.courseId}-${conflict.weekday}-${conflict.startTime}`}
                        className="text-warning-text flex items-center gap-1.5 text-xs"
                        role="status"
                      >
                        <TriangleAlert
                          aria-hidden="true"
                          className="size-3.5"
                        />
                        {translate("conflictHint", {
                          course: conflict.courseName,
                          day: translateClasses(`weekdays.${conflict.weekday}`),
                          start: conflict.startTime,
                          end: conflict.endTime,
                        })}
                      </p>
                    ))}
                  </div>
                );
              })}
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
            {activeTrainerId ? (
              <div className="mt-4">
                <InfoCallout
                  tone={conflictCount > 0 ? "warning" : "neutral"}
                  title={translate("scheduleCheckTitle")}
                >
                  {conflictCount > 0
                    ? translate("scheduleCheckConflicts", {
                        trainer: selectedTrainer?.name ?? "",
                        count: conflictCount,
                      })
                    : translate("scheduleCheckClear", {
                        trainer: selectedTrainer?.name ?? "",
                        location: selectedLocation?.name ?? "",
                      })}
                </InfoCallout>
              </div>
            ) : null}
          </SectionCard>

          {state && "error" in state ? (
            <p className="text-destructive-text text-sm" role="alert">
              {state.error}
            </p>
          ) : null}

          <div className="border-border/60 bg-card sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border p-4 shadow-sm">
            <Link
              href={cancelHref}
              className={buttonVariants({ variant: "outline" })}
            >
              <X aria-hidden="true" className="size-4" />
              {translate("cancel")}
            </Link>
            <SubmitButton
              disabled={isPending}
              pending={isPending}
              icon={<Save aria-hidden="true" className="size-4" />}
            >
              {isPending ? translate("saving") : submitLabel}
            </SubmitButton>
          </div>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <SectionCard title={translate("previewTitle")}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 text-sm font-semibold" dir="auto">
                {name.trim() || translate("previewEmptyName")}
              </h3>
              <Badge
                variant="secondary"
                className={
                  isActive
                    ? "bg-success/10 text-success-text"
                    : "bg-muted text-muted-foreground"
                }
              >
                {isActive
                  ? translate("active")
                  : translate("inactiveSuffix").trim()}
              </Badge>
            </div>
            <p className="text-muted-foreground mt-1 text-xs">
              {[
                selectedLocation?.name,
                selectedDiscipline?.name,
                selectedTrainer?.name,
              ]
                .filter(Boolean)
                .join(" · ") || translate("previewNoDetails")}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {slots.map((slot, index) => (
                <Badge key={index} variant="outline">
                  {translateClasses(`weekdays.${slot.weekday}`).slice(0, 3)}{" "}
                  {slot.startTime}–{slot.endTime}
                </Badge>
              ))}
              {slots.length === 0 ? (
                <span className="text-muted-foreground text-xs">
                  {translate("noSlotsShort")}
                </span>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {trialBookableSlots.length > 0 ? (
                <Badge
                  variant="secondary"
                  className="bg-info/10 text-info-text"
                >
                  {translate("trialBookableBadge")}
                </Badge>
              ) : (
                <Badge variant="secondary">
                  {translate("notTrialBookableBadge")}
                </Badge>
              )}
              {trialBookableSlots.length > 0 ? (
                <span className="text-muted-foreground text-xs">
                  {unlimitedTrial
                    ? translate("trialUnlimited")
                    : singleCapacity !== null
                      ? translate("trialSpots", { count: singleCapacity })
                      : hasMixedCapacities
                        ? translate("trialSpotsMixed")
                        : translate("trialUnlimited")}
                </span>
              ) : null}
            </div>
            <div className="mt-4">
              <InfoCallout
                tone="info"
                title={translate("generatedAheadTitle")}
                icon={<CalendarDays className="size-4" />}
              >
                {translate("generatedAheadBody")}
              </InfoCallout>
            </div>
          </SectionCard>

          <SectionCard
            title={translate("rosterTitle")}
            description={
              <span className="inline-flex items-center gap-1">
                <Users aria-hidden="true" className="size-3.5" />
                {translate("rosterEligible", { count: eligibleCount })}
              </span>
            }
          >
            <p className="text-muted-foreground text-sm">
              {locationId && disciplineId
                ? translate("rosterHint", {
                    location: selectedLocation?.name ?? "",
                    discipline: selectedDiscipline?.name ?? "",
                  })
                : translate("rosterNoSelection")}
            </p>
            <p className="text-muted-foreground mt-2 text-xs">
              {translate("rosterEstimate")}
            </p>
          </SectionCard>

          <InfoCallout tone="info" title={translate("trialBookingTitle")}>
            {translate("trialBookingBody")}
          </InfoCallout>
        </aside>
      </div>
    </ActionForm>
  );
}
