"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Check, Plus, Save, Upload, UserRound, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { useFormToast } from "@/hooks/use-form-toast";
import { localCalendarDateIso } from "@/lib/calendar-date";
import { COUNTRIES, countryName } from "@/lib/countries";
import {
  createHouseholdAction,
  type HouseholdActionState,
} from "@/lib/actions/households";
import {
  GUARDIAN_RELATIONSHIPS,
  STUDENT_STATUSES,
  type GuardianRelationship,
} from "@/lib/schemas/student";
import { cn } from "@/lib/utils";

export type StudentFormLocation = {
  id: string;
  name: string;
  isActive: boolean;
};

export type StudentFormDiscipline = {
  id: string;
  name: string;
  isActive: boolean;
};

export type StudentFormValues = {
  id?: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dateOfBirth: string;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  guardianName: string | null;
  guardianEmail: string | null;
  guardianPhone: string | null;
  guardianRelationship: string | null;
  medicalMedications: string | null;
  medicalConditions: string | null;
  medicalInjuries: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string | null;
  status: string;
  notes: string | null;
  photoKey: string | null;
  locationIds: string[];
  primaryLocationId: string | null;
  disciplineIds: string[];
  householdId?: string | null;
};

export type StudentFormState =
  | { error: string; fieldErrors?: Record<string, string> }
  | { ok: true; message: string }
  | undefined;

const RELATIONSHIP_MESSAGE_KEYS: Record<GuardianRelationship, string> = {
  Mother: "mother",
  Father: "father",
  Parent: "parent",
  "Step-parent": "stepParent",
  Grandparent: "grandparent",
  Sibling: "sibling",
  "Aunt/Uncle": "auntUncle",
  "Legal guardian": "legalGuardian",
  Carer: "carer",
  Other: "other",
};

type StudentFormAction = (
  state: StudentFormState,
  formData: FormData,
) => Promise<StudentFormState>;

type StudentFormProps = {
  action: StudentFormAction;
  values?: StudentFormValues;
  locations: StudentFormLocation[];
  disciplines: StudentFormDiscipline[];
  households: { id: string; name: string }[];
  defaultCountry: string;
  submitLabel: string;
  studentId?: string;
  canViewMedical: boolean;
  defaultStatus?: string;
  defaultHouseholdId?: string;
  cancelHref: string;
  joinedAtLabel?: string;
  beltHistoryDisciplineIds?: string[];
  canCreateHousehold?: boolean;
};

export function StudentForm(props: StudentFormProps) {
  const fingerprint = JSON.stringify([
    props.values,
    props.locations,
    props.disciplines,
    props.defaultCountry,
    props.canViewMedical,
    props.defaultStatus,
    props.defaultHouseholdId,
    props.cancelHref,
    props.joinedAtLabel,
    props.beltHistoryDisciplineIds,
    props.canCreateHousehold,
  ]);
  return <StudentFormFields key={fingerprint} {...props} />;
}

function InlineCreateHouseholdForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (household: { id: string; name: string }) => void;
}) {
  const translate = useTranslations("Students.households");
  const [state, formAction, isPending] = useActionState<
    HouseholdActionState,
    FormData
  >(createHouseholdAction, undefined);
  useFormToast(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const createdId = saved ? state.household?.id : undefined;
  const createdName = saved ? state.household?.name : undefined;
  const handledRef = useRef<string | null>(null);

  useEffect(() => {
    if (!createdId || !createdName || handledRef.current === createdId) return;
    handledRef.current = createdId;
    onCreated({ id: createdId, name: createdName });
  }, [createdId, createdName, onCreated]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <FormField label={translate("name")} htmlFor="inline-household-name">
        <Input
          id="inline-household-name"
          name="name"
          dir="auto"
          required
          maxLength={80}
          placeholder={translate("namePlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("contactName")}
        htmlFor="inline-household-contact-name"
      >
        <Input
          id="inline-household-contact-name"
          name="contactName"
          dir="auto"
          maxLength={80}
          placeholder={translate("contactPlaceholder")}
        />
      </FormField>
      <FormField
        label={translate("contactEmail")}
        htmlFor="inline-household-contact-email"
      >
        <Input
          id="inline-household-contact-email"
          name="contactEmail"
          type="email"
          dir="auto"
          maxLength={120}
        />
      </FormField>
      <FormField
        label={translate("contactPhone")}
        htmlFor="inline-household-contact-phone"
      >
        <Input
          id="inline-household-contact-phone"
          name="contactPhone"
          type="tel"
          dir="auto"
          maxLength={40}
        />
      </FormField>
      <FormField label={translate("notes")} htmlFor="inline-household-notes">
        <Textarea
          id="inline-household-notes"
          name="notes"
          dir="auto"
          rows={3}
          maxLength={2000}
          placeholder={translate("notesPlaceholder")}
        />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {saved && state && "message" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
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
            pending={isPending}
            type="submit"
            disabled={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("creating") : translate("create")}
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

function StudentFormFields({
  action,
  values,
  locations,
  disciplines,
  households: initialHouseholds,
  defaultCountry,
  submitLabel,
  studentId,
  canViewMedical,
  defaultStatus,
  defaultHouseholdId,
  cancelHref,
  joinedAtLabel,
  beltHistoryDisciplineIds = [],
  canCreateHousehold = false,
}: StudentFormProps) {
  const translate = useTranslations("Students.form");
  const translateStatus = useTranslations("Students.status");
  const locale = useLocale();
  const [state, formAction, isPending] = useActionState<
    StudentFormState,
    FormData
  >(action, undefined);
  useActionFeedback(state);

  const fieldErrors = state && "error" in state ? state.fieldErrors : undefined;
  const fieldError = (field: string) => fieldErrors?.[field];

  useEffect(() => {
    if (!state || !("error" in state) || !state.fieldErrors) return;
    const firstField = Object.keys(state.fieldErrors)[0];
    if (!firstField) return;
    const groupHeadings: Record<string, string> = {
      locationIds: "student-locations-heading",
      disciplineIds: "student-disciplines-heading",
    };
    const target = groupHeadings[firstField]
      ? document.getElementById(groupHeadings[firstField])
      : (document.getElementById(firstField) ??
        document.querySelector<HTMLElement>(`[name="${firstField}"]`));
    target?.focus();
  }, [state]);

  const [removePhoto, setRemovePhoto] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [firstName, setFirstName] = useState(values?.firstName ?? "");
  const [lastName, setLastName] = useState(values?.lastName ?? "");
  const [selectedStatus, setSelectedStatus] = useState(
    values?.status ?? defaultStatus ?? "TRIAL",
  );
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(
    values?.locationIds ?? [],
  );
  const [primaryLocationId, setPrimaryLocationId] = useState<string>(
    values?.primaryLocationId ?? values?.locationIds[0] ?? "",
  );
  const [selectedDisciplineIds, setSelectedDisciplineIds] = useState<string[]>(
    values?.disciplineIds ?? [],
  );
  const [households, setHouseholds] =
    useState<{ id: string; name: string }[]>(initialHouseholds);
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string>(
    values?.householdId ?? defaultHouseholdId ?? "",
  );
  const [confirmDisciplineRemoval, setConfirmDisciplineRemoval] =
    useState(false);
  const {
    open: householdOpen,
    setOpen: setHouseholdOpen,
    close: closeHousehold,
    onOpenChange: onHouseholdOpenChange,
    triggerRef: householdTriggerRef,
  } = useActionSheet();

  const handleHouseholdCreated = useCallback(
    (household: { id: string; name: string }) => {
      setHouseholds((previous) =>
        previous.some((row) => row.id === household.id)
          ? previous
          : [...previous, household].sort((a, b) =>
              a.name.localeCompare(b.name),
            ),
      );
      setSelectedHouseholdId(household.id);
      setDirty(true);
    },
    [],
  );

  const toggleLocation = (locationId: string, checked: boolean) => {
    setDirty(true);
    setSelectedLocationIds((previous) => {
      const next = checked
        ? [...previous, locationId]
        : previous.filter((id) => id !== locationId);
      if (!checked && primaryLocationId === locationId) {
        setPrimaryLocationId(next[0] ?? "");
      }
      if (checked && !primaryLocationId) {
        setPrimaryLocationId(locationId);
      }
      return next;
    });
  };

  const toggleDiscipline = (disciplineId: string, checked: boolean) => {
    setDirty(true);
    setSelectedDisciplineIds((previous) =>
      checked
        ? [...previous, disciplineId]
        : previous.filter((id) => id !== disciplineId),
    );
  };

  const originalDisciplineIds = values?.disciplineIds ?? [];
  const removedHistoryDisciplines = originalDisciplineIds.filter(
    (disciplineId) =>
      beltHistoryDisciplineIds.includes(disciplineId) &&
      !selectedDisciplineIds.includes(disciplineId),
  );
  const removedHistoryNames = removedHistoryDisciplines
    .map(
      (disciplineId) =>
        disciplines.find((discipline) => discipline.id === disciplineId)?.name,
    )
    .filter((name): name is string => Boolean(name));

  const selectedLocationNames = selectedLocationIds
    .map((locationId) =>
      locations.find((location) => location.id === locationId),
    )
    .filter((location): location is StudentFormLocation => Boolean(location))
    .map((location) => location.name);
  const selectedDisciplineNames = selectedDisciplineIds
    .map((disciplineId) =>
      disciplines.find((discipline) => discipline.id === disciplineId),
    )
    .filter((discipline): discipline is StudentFormDiscipline =>
      Boolean(discipline),
    )
    .map((discipline) => discipline.name);
  const displayName =
    [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") ||
    translate("summaryEmpty");
  const initials =
    [firstName.trim(), lastName.trim()]
      .filter(Boolean)
      .map((part) => part[0]?.toUpperCase())
      .join("") || null;
  const dateValue = values?.dateOfBirth ?? "";
  const hasExistingPhoto = Boolean(values?.photoKey && values?.id);
  const photoUrl = hasExistingPhoto
    ? `/api/students/${values?.id}/photo?v=${values?.photoKey}`
    : null;
  const needsRemovalConfirmation = removedHistoryDisciplines.length > 0;
  const isEdit = Boolean(studentId);

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <ActionForm
          id="student-form"
          action={formAction}
          className="flex min-w-0 flex-col gap-4"
          onChange={() => setDirty(true)}
        >
          {studentId ? (
            <input type="hidden" name="studentId" value={studentId} />
          ) : null}
          <input
            type="hidden"
            name="removePhoto"
            value={removePhoto ? "true" : "false"}
          />
          <input
            type="hidden"
            name="confirmDisciplineRemoval"
            value={
              needsRemovalConfirmation && confirmDisciplineRemoval
                ? "true"
                : "false"
            }
          />

          <SectionCard
            title={translate("sections.basics")}
            description={translate("sections.basicsHint")}
            actions={
              dirty ? (
                <Badge
                  variant="secondary"
                  className="bg-warning/10 text-warning-text"
                >
                  {translate("unsavedChanges")}
                </Badge>
              ) : null
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={translate("firstName")}
                htmlFor="firstName"
                error={fieldError("firstName")}
              >
                <Input
                  id="firstName"
                  name="firstName"
                  dir="auto"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  required
                />
              </FormField>
              <FormField
                label={translate("lastName")}
                htmlFor="lastName"
                error={fieldError("lastName")}
              >
                <Input
                  id="lastName"
                  name="lastName"
                  dir="auto"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  required
                />
              </FormField>
              <FormField
                label={translate("email")}
                htmlFor="email"
                helpText={translate("emailHelp")}
                error={fieldError("email")}
              >
                <Input
                  id="email"
                  name="email"
                  dir="auto"
                  type="email"
                  placeholder={translate("emailPlaceholder")}
                  defaultValue={values?.email ?? ""}
                />
              </FormField>
              <FormField
                label={translate("phone")}
                htmlFor="phone"
                helpText={translate("phoneHelp")}
              >
                <Input
                  id="phone"
                  name="phone"
                  placeholder={translate("phonePlaceholder")}
                  defaultValue={values?.phone ?? ""}
                />
              </FormField>
              <FormField label={translate("dateOfBirth")} htmlFor="dateOfBirth">
                <Input
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  defaultValue={dateValue}
                  max={localCalendarDateIso()}
                />
              </FormField>
              <FormField label={translate("status")} htmlFor="status">
                <select
                  id="status"
                  name="status"
                  value={selectedStatus}
                  onChange={(event) => setSelectedStatus(event.target.value)}
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                >
                  {STUDENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {translateStatus(status)}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <div className="border-border/60 mt-4 border-t pt-4">
              <h3 className="mb-2 text-sm font-medium">
                {translate("address")}
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label={translate("street")}
                  htmlFor="addressLine"
                  className="sm:col-span-3"
                >
                  <Input
                    id="addressLine"
                    name="addressLine"
                    dir="auto"
                    placeholder={translate("streetPlaceholder")}
                    defaultValue={values?.addressLine ?? ""}
                    maxLength={200}
                  />
                </FormField>
                <FormField label={translate("city")} htmlFor="city">
                  <Input
                    id="city"
                    name="city"
                    dir="auto"
                    defaultValue={values?.city ?? ""}
                    maxLength={80}
                  />
                </FormField>
                <FormField label={translate("state")} htmlFor="state">
                  <Input
                    id="state"
                    name="state"
                    dir="auto"
                    defaultValue={values?.state ?? ""}
                    maxLength={80}
                  />
                </FormField>
                <FormField label={translate("postcode")} htmlFor="postcode">
                  <Input
                    id="postcode"
                    name="postcode"
                    dir="auto"
                    defaultValue={values?.postcode ?? ""}
                    maxLength={20}
                  />
                </FormField>
                <FormField
                  label={translate("country")}
                  htmlFor="country"
                  className="sm:col-span-3"
                >
                  <select
                    id="country"
                    name="country"
                    defaultValue={values?.country ?? defaultCountry}
                    className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                  >
                    <option value="">{translate("none")}</option>
                    {COUNTRIES.map((code) => (
                      <option key={code} value={code}>
                        {countryName(code, locale)}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title={translate("sections.locations")}
            description={translate("sections.locationsHint")}
          >
            <h3
              id="student-locations-heading"
              tabIndex={-1}
              className="text-sm font-medium outline-none"
            >
              {translate("locationsLabel")}
            </h3>
            <p className="text-muted-foreground mb-2 text-xs">
              {translate("locationsHint")}
            </p>
            <div className="flex flex-col gap-2">
              <div className="grid gap-2 sm:grid-cols-2">
                {locations.map((location) => {
                  const checked = selectedLocationIds.includes(location.id);
                  return (
                    <label
                      key={location.id}
                      className="flex items-center gap-2 rounded-md border p-2 text-sm"
                    >
                      <Checkbox
                        name="locationIds"
                        value={location.id}
                        defaultChecked={checked}
                        onCheckedChange={(next: boolean | "indeterminate") =>
                          toggleLocation(location.id, next === true)
                        }
                      />
                      <span className="min-w-0 flex-1">
                        {location.name}
                        {location.isActive ? null : (
                          <span className="text-muted-foreground">
                            {" "}
                            {translate("inactive")}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
              {locations.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translate("noLocations")}
                </p>
              ) : null}
              {fieldError("locationIds") ? (
                <p className="text-destructive-text text-xs" role="alert">
                  {fieldError("locationIds")}
                </p>
              ) : null}
            </div>
            <div className="mt-4 max-w-xs">
              <FormField
                label={`${translate("primary")} *`}
                htmlFor="primaryLocationId"
                error={fieldError("primaryLocationId")}
              >
                <select
                  id="primaryLocationId"
                  name="primaryLocationId"
                  value={primaryLocationId}
                  onChange={(event) => {
                    setPrimaryLocationId(event.target.value);
                    setDirty(true);
                  }}
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                >
                  <option value="">{translate("choose")}</option>
                  {locations
                    .filter((location) =>
                      selectedLocationIds.includes(location.id),
                    )
                    .map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name}
                      </option>
                    ))}
                </select>
              </FormField>
            </div>

            <div className="border-border/60 mt-4 border-t pt-4">
              <h3
                id="student-disciplines-heading"
                tabIndex={-1}
                className="text-sm font-medium outline-none"
              >
                {translate("disciplinesLabel")}
              </h3>
              <p className="text-muted-foreground mb-2 text-xs">
                {translate("disciplinesHint")}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {disciplines.map((discipline) => {
                  const checked = selectedDisciplineIds.includes(discipline.id);
                  return (
                    <label
                      key={discipline.id}
                      className="flex items-center gap-2 rounded-md border p-2 text-sm"
                    >
                      <Checkbox
                        name="disciplineIds"
                        value={discipline.id}
                        defaultChecked={checked}
                        onCheckedChange={(next: boolean | "indeterminate") =>
                          toggleDiscipline(discipline.id, next === true)
                        }
                      />
                      <span className="min-w-0 flex-1">
                        {discipline.name}
                        {discipline.isActive ? null : (
                          <span className="text-muted-foreground">
                            {" "}
                            {translate("inactive")}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
              {disciplines.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {translate("noDisciplines")}
                </p>
              ) : null}
              {fieldError("disciplineIds") ? (
                <p className="text-destructive-text mt-2 text-xs" role="alert">
                  {fieldError("disciplineIds")}
                </p>
              ) : null}
              {needsRemovalConfirmation ? (
                <div className="mt-3">
                  <InfoCallout
                    tone="warning"
                    title={translate("disciplineRemovalTitle")}
                  >
                    <p>
                      {translate("disciplineRemovalBody", {
                        names: removedHistoryNames.join(", "),
                      })}
                    </p>
                    <label className="text-foreground mt-3 flex items-start gap-2">
                      <Checkbox
                        checked={confirmDisciplineRemoval}
                        onCheckedChange={(next: boolean | "indeterminate") =>
                          setConfirmDisciplineRemoval(next === true)
                        }
                      />
                      <span>{translate("disciplineRemovalConfirm")}</span>
                    </label>
                  </InfoCallout>
                </div>
              ) : null}
            </div>
          </SectionCard>

          <SectionCard
            title={translate("sections.guardian")}
            description={translate("sections.guardianHint")}
          >
            <div className="grid gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <FormField
                  label={translate("householdOptional")}
                  htmlFor="householdId"
                  helpText={translate("householdHint")}
                  className="min-w-60 flex-1"
                  error={fieldError("householdId")}
                >
                  <select
                    id="householdId"
                    name="householdId"
                    value={selectedHouseholdId}
                    onChange={(event) => {
                      setSelectedHouseholdId(event.target.value);
                      setDirty(true);
                    }}
                    className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                  >
                    <option value="">{translate("noHousehold")}</option>
                    {households.map((household) => (
                      <option key={household.id} value={household.id}>
                        {household.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                {canCreateHousehold ? (
                  <Button
                    type="button"
                    variant="outline"
                    ref={householdTriggerRef}
                    onClick={() => setHouseholdOpen(true)}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    {translate("newHousehold")}
                  </Button>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label={translate("guardianName")}
                  htmlFor="guardianName"
                >
                  <Input
                    id="guardianName"
                    name="guardianName"
                    dir="auto"
                    placeholder={translate("guardianNamePlaceholder")}
                    defaultValue={values?.guardianName ?? ""}
                  />
                </FormField>
                <FormField
                  label={translate("guardianEmail")}
                  htmlFor="guardianEmail"
                  error={fieldError("guardianEmail")}
                >
                  <Input
                    id="guardianEmail"
                    name="guardianEmail"
                    dir="auto"
                    type="email"
                    defaultValue={values?.guardianEmail ?? ""}
                  />
                </FormField>
                <FormField
                  label={translate("guardianPhone")}
                  htmlFor="guardianPhone"
                >
                  <Input
                    id="guardianPhone"
                    name="guardianPhone"
                    defaultValue={values?.guardianPhone ?? ""}
                  />
                </FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  label={translate("relationship")}
                  htmlFor="guardianRelationship"
                >
                  <select
                    id="guardianRelationship"
                    name="guardianRelationship"
                    defaultValue={values?.guardianRelationship ?? ""}
                    className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                  >
                    <option value="">{translate("notStated")}</option>
                    {GUARDIAN_RELATIONSHIPS.map((relationship) => (
                      <option key={relationship} value={relationship}>
                        {translate(
                          `relationships.${RELATIONSHIP_MESSAGE_KEYS[relationship]}`,
                        )}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            </div>
          </SectionCard>

          <SectionCard title={translate("sections.medical")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={translate("emergencyName")}
                htmlFor="emergencyContactName"
              >
                <Input
                  id="emergencyContactName"
                  name="emergencyContactName"
                  dir="auto"
                  placeholder={translate("emergencyNamePlaceholder")}
                  defaultValue={values?.emergencyContactName ?? ""}
                />
              </FormField>
              <FormField
                label={translate("emergencyPhone")}
                htmlFor="emergencyContactPhone"
              >
                <Input
                  id="emergencyContactPhone"
                  name="emergencyContactPhone"
                  placeholder={translate("phonePlaceholder")}
                  defaultValue={values?.emergencyContactPhone ?? ""}
                />
              </FormField>
            </div>

            {canViewMedical ? (
              <div className="border-border/60 mt-4 grid gap-4 border-t pt-4">
                <p className="text-muted-foreground text-xs">
                  {translate("medicalNote")}
                </p>
                <FormField
                  label={translate("medications")}
                  htmlFor="medicalMedications"
                >
                  <Textarea
                    id="medicalMedications"
                    name="medicalMedications"
                    rows={2}
                    defaultValue={values?.medicalMedications ?? ""}
                  />
                </FormField>
                <FormField
                  label={translate("conditions")}
                  htmlFor="medicalConditions"
                >
                  <Textarea
                    id="medicalConditions"
                    name="medicalConditions"
                    rows={2}
                    placeholder={translate("conditionsPlaceholder")}
                    defaultValue={values?.medicalConditions ?? ""}
                  />
                </FormField>
                <FormField
                  label={translate("injuries")}
                  htmlFor="medicalInjuries"
                >
                  <Textarea
                    id="medicalInjuries"
                    name="medicalInjuries"
                    rows={2}
                    defaultValue={values?.medicalInjuries ?? ""}
                  />
                </FormField>
              </div>
            ) : isEdit ? (
              <div className="mt-4">
                <InfoCallout
                  tone="warning"
                  title={translate("phiProtectedTitle")}
                >
                  {translate("phiProtectedBody")}
                </InfoCallout>
              </div>
            ) : null}

            <div className="border-border/60 mt-4 border-t pt-4">
              <FormField label={translate("notes")} htmlFor="notes">
                <Textarea
                  id="notes"
                  name="notes"
                  dir="auto"
                  rows={3}
                  placeholder={translate("notesPlaceholder")}
                  defaultValue={values?.notes ?? ""}
                />
              </FormField>
            </div>
          </SectionCard>

          {state && "error" in state ? (
            <p className="text-destructive-text text-sm" role="alert">
              {state.error}
            </p>
          ) : null}

          <div className="border-border/60 bg-card sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 shadow-sm">
            <div className="min-w-0 text-sm">
              {dirty ? (
                <Badge
                  variant="secondary"
                  className="bg-warning/10 text-warning-text"
                >
                  {translate("unsavedChanges")}
                </Badge>
              ) : isEdit ? (
                <span className="text-muted-foreground">
                  {translate("changesSavedHint")}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              <Link
                href={cancelHref}
                className={buttonVariants({ variant: "outline" })}
              >
                <X aria-hidden="true" className="size-4" />
                {translate("cancel")}
              </Link>
              <SubmitButton
                type="submit"
                disabled={
                  isPending ||
                  (needsRemovalConfirmation && !confirmDisciplineRemoval)
                }
                pending={isPending}
                icon={<Save aria-hidden="true" className="size-4" />}
              >
                {isPending ? translate("saving") : submitLabel}
              </SubmitButton>
            </div>
          </div>
        </ActionForm>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
          <SectionCard
            title={
              isEdit ? translate("identityTitle") : translate("summaryTitle")
            }
            description={isEdit ? undefined : translate("summaryDescription")}
          >
            <div className="flex items-center gap-3">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={translate("photoAlt")}
                  className={cn(
                    "size-14 rounded-full border object-cover",
                    removePhoto && "opacity-40",
                  )}
                />
              ) : (
                <div className="bg-muted text-muted-foreground flex size-14 items-center justify-center rounded-full border text-sm font-semibold">
                  {initials ?? (
                    <UserRound aria-hidden="true" className="size-6" />
                  )}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" dir="auto">
                  {displayName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">
                    {translateStatus(selectedStatus)}
                  </Badge>
                  {isEdit && joinedAtLabel ? (
                    <span className="text-muted-foreground text-xs">
                      {translate("joined", { date: joinedAtLabel })}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <dl className="mt-4 grid gap-2 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("summaryLocations")}
                </dt>
                <dd className="text-end font-medium" dir="auto">
                  {selectedLocationNames.length > 0
                    ? selectedLocationNames.join(", ")
                    : translate("summaryEmpty")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("summaryDisciplines")}
                </dt>
                <dd className="text-end font-medium" dir="auto">
                  {selectedDisciplineNames.length > 0
                    ? selectedDisciplineNames.join(", ")
                    : translate("summaryEmpty")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">
                  {translate("summaryPhoto")}
                </dt>
                <dd className="text-end font-medium">
                  {values?.photoKey && !removePhoto
                    ? translate("summaryPhotoCurrent")
                    : translate("summaryPhotoNone")}
                </dd>
              </div>
            </dl>

            <div className="border-border/60 mt-4 border-t pt-4">
              {photoUrl && !removePhoto ? (
                <div className="flex flex-wrap items-center gap-2">
                  <ConfirmDialog
                    title={translate("removePhotoTitle")}
                    description={translate("removePhotoDescription")}
                    confirmLabel={translate("removePhoto")}
                    onConfirm={() => {
                      setRemovePhoto(true);
                      setDirty(true);
                    }}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive-text w-fit"
                    >
                      <X aria-hidden="true" className="size-4" />
                      {translate("removePhoto")}
                    </Button>
                  </ConfirmDialog>
                </div>
              ) : null}
              {removePhoto ? (
                <p className="text-destructive-text mb-2 text-xs" role="status">
                  {translate("removePhotoDescription")}
                </p>
              ) : null}
              <FormField
                label={
                  hasExistingPhoto
                    ? translate("replacePhoto")
                    : translate("uploadPhoto")
                }
                htmlFor="photoFile"
                helpText={translate("photoHint")}
              >
                <Input
                  id="photoFile"
                  name="photoFile"
                  form="student-form"
                  type="file"
                  accept="image/*"
                  className="cursor-pointer"
                  onChange={() => {
                    setRemovePhoto(false);
                    setDirty(true);
                  }}
                />
              </FormField>
              {!hasExistingPhoto ? (
                <p className="text-muted-foreground mt-2 flex items-center gap-1.5 text-xs">
                  <Upload aria-hidden="true" className="size-3.5" />
                  {translate("photoSummaryNone")}
                </p>
              ) : null}
            </div>
          </SectionCard>

          {!isEdit ? (
            <InfoCallout tone="info" title={translate("afterSavingTitle")}>
              {translate("afterSavingBody")}
            </InfoCallout>
          ) : (
            <InfoCallout tone="info" title={translate("whatChangesTitle")}>
              <p>
                {translate("whatChangesBody", {
                  locations:
                    selectedLocationNames.join(", ") ||
                    translate("summaryEmpty"),
                  disciplines:
                    selectedDisciplineNames.join(", ") ||
                    translate("summaryEmpty"),
                  photo:
                    values?.photoKey && !removePhoto
                      ? translate("summaryPhotoCurrent")
                      : translate("summaryPhotoNone"),
                })}
              </p>
            </InfoCallout>
          )}
        </aside>
      </div>

      {canCreateHousehold ? (
        <Sheet open={householdOpen} onOpenChange={onHouseholdOpenChange}>
          <SheetContent className="w-full overflow-y-auto sm:max-w-md">
            <SheetHeader>
              <SheetTitle>{translate("newHouseholdTitle")}</SheetTitle>
              <SheetDescription>
                {translate("newHouseholdDescription")}
              </SheetDescription>
            </SheetHeader>
            <InlineCreateHouseholdForm
              key={householdOpen ? "open" : "closed"}
              onClose={closeHousehold}
              onCreated={handleHouseholdCreated}
            />
          </SheetContent>
        </Sheet>
      ) : null}
    </>
  );
}
