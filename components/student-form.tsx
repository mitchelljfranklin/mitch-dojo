"use client";

import { useActionState, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Save, Trash2 } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { localCalendarDateIso } from "@/lib/calendar-date";
import { COUNTRIES, countryName } from "@/lib/countries";
import {
  GUARDIAN_RELATIONSHIPS,
  STUDENT_STATUSES,
  type GuardianRelationship,
} from "@/lib/schemas/student";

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

// Stored relationship values stay in English; only the label is translated.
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
};

// The form's uncontrolled inputs (checkboxes, selects) only read their
// defaults at mount. Keying the inner form on a fingerprint of the server
// data remounts it whenever a refresh delivers changed values — e.g. right
// after a successful save — while leaving in-progress edits untouched when
// nothing changed (a failed save never triggers a refresh).
export function StudentForm(props: StudentFormProps) {
  const fingerprint = JSON.stringify([
    props.values,
    props.locations,
    props.disciplines,
    props.households,
    props.defaultCountry,
    props.canViewMedical,
    props.defaultStatus,
    props.defaultHouseholdId,
  ]);
  return <StudentFormInner key={fingerprint} {...props} />;
}

function StudentFormInner({
  action,
  values,
  locations,
  disciplines,
  households,
  defaultCountry,
  submitLabel,
  studentId,
  canViewMedical,
  defaultStatus,
  defaultHouseholdId,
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

  // Move focus to the first field the server flagged so keyboard users land on
  // the control that needs fixing.
  useEffect(() => {
    if (!state || !("error" in state) || !state.fieldErrors) return;
    const firstField = Object.keys(state.fieldErrors)[0];
    if (!firstField) return;
    const target =
      document.getElementById(firstField) ??
      document.querySelector<HTMLElement>(`[name="${firstField}"]`);
    target?.focus();
  }, [state]);

  const [removePhoto, setRemovePhoto] = useState(false);
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(
    values?.locationIds ?? [],
  );
  const [primaryLocationId, setPrimaryLocationId] = useState<string>(
    values?.primaryLocationId ?? values?.locationIds[0] ?? "",
  );
  const [selectedDisciplineIds, setSelectedDisciplineIds] = useState<string[]>(
    values?.disciplineIds ?? [],
  );

  const toggleLocation = (locationId: string, checked: boolean) => {
    setSelectedLocationIds((previous) =>
      checked
        ? [...previous, locationId]
        : previous.filter((id) => id !== locationId),
    );
  };

  const toggleDiscipline = (disciplineId: string, checked: boolean) => {
    setSelectedDisciplineIds((previous) =>
      checked
        ? [...previous, disciplineId]
        : previous.filter((id) => id !== disciplineId),
    );
  };

  const dateValue = values?.dateOfBirth ?? "";

  return (
    <ActionForm
      id="student-form"
      action={formAction}
      className="flex flex-col gap-6"
    >
      {studentId ? (
        <input type="hidden" name="studentId" value={studentId} />
      ) : null}
      <input
        type="hidden"
        name="removePhoto"
        value={removePhoto ? "true" : "false"}
      />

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
            defaultValue={values?.firstName}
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
            defaultValue={values?.lastName}
            required
          />
        </FormField>
        <FormField
          label={translate("email")}
          htmlFor="email"
          error={fieldError("email")}
        >
          <Input
            id="email"
            name="email"
            dir="auto"
            type="email"
            defaultValue={values?.email ?? ""}
          />
        </FormField>
        <FormField label={translate("phone")} htmlFor="phone">
          <Input id="phone" name="phone" defaultValue={values?.phone ?? ""} />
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
            defaultValue={values?.status ?? defaultStatus ?? "TRIAL"}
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

      <div className="border-t pt-4">
        <h3 className="mb-2 text-sm font-medium">{translate("address")}</h3>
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

      <div className="border-t pt-4">
        <h3 className="mb-2 text-sm font-medium">{translate("guardian")}</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label={translate("name")} htmlFor="guardianName">
            <Input
              id="guardianName"
              name="guardianName"
              dir="auto"
              defaultValue={values?.guardianName ?? ""}
            />
          </FormField>
          <FormField
            label={translate("email")}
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
          <FormField label={translate("phone")} htmlFor="guardianPhone">
            <Input
              id="guardianPhone"
              name="guardianPhone"
              defaultValue={values?.guardianPhone ?? ""}
            />
          </FormField>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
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

      {canViewMedical ? (
        <div className="border-t pt-4">
          <h3 className="mb-2 text-sm font-medium">
            {translate("medical")}{" "}
            <span className="text-muted-foreground text-xs font-normal">
              {translate("medicalNote")}
            </span>
          </h3>
          <div className="grid gap-4">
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
                defaultValue={values?.medicalConditions ?? ""}
              />
            </FormField>
            <FormField label={translate("injuries")} htmlFor="medicalInjuries">
              <Textarea
                id="medicalInjuries"
                name="medicalInjuries"
                rows={2}
                defaultValue={values?.medicalInjuries ?? ""}
              />
            </FormField>
          </div>
        </div>
      ) : null}

      <div className="border-t pt-4">
        <h3 className="mb-2 text-sm font-medium">{translate("emergency")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={translate("name")} htmlFor="emergencyContactName">
            <Input
              id="emergencyContactName"
              name="emergencyContactName"
              dir="auto"
              defaultValue={values?.emergencyContactName ?? ""}
            />
          </FormField>
          <FormField label={translate("phone")} htmlFor="emergencyContactPhone">
            <Input
              id="emergencyContactPhone"
              name="emergencyContactPhone"
              defaultValue={values?.emergencyContactPhone ?? ""}
            />
          </FormField>
        </div>
      </div>

      <div className="border-t pt-4">
        <h3 className="text-sm font-medium">{translate("locations")}</h3>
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
            label={translate("primary")}
            htmlFor="primaryLocationId"
            error={fieldError("primaryLocationId")}
          >
            <select
              id="primaryLocationId"
              name="primaryLocationId"
              value={primaryLocationId}
              onChange={(event) => setPrimaryLocationId(event.target.value)}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
            >
              <option value="">{translate("choose")}</option>
              {locations
                .filter((location) => selectedLocationIds.includes(location.id))
                .map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
            </select>
          </FormField>
        </div>
      </div>

      <div className="border-t pt-4">
        <h3 className="text-sm font-medium">{translate("disciplines")}</h3>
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
      </div>

      {households.length > 0 ? (
        <div className="border-t pt-4">
          <FormField
            label={translate("household")}
            htmlFor="householdId"
            helpText={translate("householdHint")}
            className="max-w-md"
          >
            <select
              id="householdId"
              name="householdId"
              defaultValue={values?.householdId ?? defaultHouseholdId ?? ""}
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
        </div>
      ) : null}

      <div className="border-t pt-4">
        <h3 className="mb-2 text-sm font-medium">{translate("photo")}</h3>
        {values?.photoKey ? (
          <div className="flex items-center gap-3">
            <img
              src={`/api/students/${values.id}/photo?v=${values.photoKey}`}
              alt={translate("photoAlt")}
              className={`size-16 rounded-md border object-cover ${removePhoto ? "opacity-40" : ""}`}
            />
            <ConfirmDialog
              title={translate("removePhotoTitle")}
              description={translate("removePhotoDescription")}
              confirmLabel={translate("removePhoto")}
              onConfirm={() => setRemovePhoto(true)}
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive-text w-fit"
              >
                <Trash2 aria-hidden="true" className="size-4" />
                {translate("removePhoto")}
              </Button>
            </ConfirmDialog>
          </div>
        ) : null}
        <FormField
          label={translate("uploadPhoto")}
          htmlFor="photoFile"
          helpText={translate("photoHint")}
          className="max-w-sm"
        >
          <Input
            id="photoFile"
            name="photoFile"
            type="file"
            accept="image/*"
            className="cursor-pointer"
            onChange={() => setRemovePhoto(false)}
          />
        </FormField>
        {removePhoto ? (
          <p className="text-destructive-text text-xs" role="status">
            {translate("removePhotoDescription")}
          </p>
        ) : null}
      </div>

      <FormField label={translate("notes")} htmlFor="notes">
        <Textarea
          id="notes"
          name="notes"
          dir="auto"
          rows={3}
          defaultValue={values?.notes ?? ""}
        />
      </FormField>

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="border-border/60 flex items-center justify-end gap-3 border-t pt-4">
        <SubmitButton
          type="submit"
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
