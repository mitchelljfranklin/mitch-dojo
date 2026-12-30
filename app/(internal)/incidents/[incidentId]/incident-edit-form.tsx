"use client";

import { ActionForm } from "@/components/action-form";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Save } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import {
  type IncidentActionState,
  updateIncidentAction,
} from "@/lib/actions/incidents";
import { INCIDENT_NONE, INCIDENT_SEVERITIES } from "@/lib/schemas/incident";

type Option = { id: string; name: string; inactive?: boolean };

export function IncidentEditForm({
  incidentId,
  title,
  occurredAt,
  occurredTime,
  severity,
  description,
  injuryDescription,
  treatmentGiven,
  medicalAttentionRequired,
  actionsTaken,
  studentId,
  locationId,
  students,
  locations,
}: {
  incidentId: string;
  title: string;
  occurredAt: string;
  occurredTime: string;
  severity: string;
  description: string;
  injuryDescription: string;
  treatmentGiven: string;
  medicalAttentionRequired: boolean;
  actionsTaken: string;
  studentId: string;
  locationId: string;
  students: Option[];
  locations: Option[];
}) {
  const translate = useTranslations("Incidents");
  const translateForm = useTranslations("Incidents.form");
  const translateEdit = useTranslations("Incidents.edit");
  const translateStudentsForm = useTranslations("Students.form");
  const [state, formAction, isPending] = useActionState<
    IncidentActionState,
    FormData
  >(updateIncidentAction, undefined);
  useActionFeedback(state);

  return (
    <ActionForm action={formAction} className="grid max-w-2xl gap-4">
      <input type="hidden" name="incidentId" value={incidentId} />
      <FormField label={translateForm("title")} htmlFor="title">
        <Input
          id="title"
          name="title"
          dir="auto"
          defaultValue={title}
          required
          maxLength={120}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={translateForm("date")} htmlFor="occurredAt">
          <Input
            id="occurredAt"
            name="occurredAt"
            type="date"
            defaultValue={occurredAt}
            required
          />
        </FormField>
        <FormField label={translateForm("time")} htmlFor="occurredTime">
          <Input
            id="occurredTime"
            name="occurredTime"
            type="time"
            defaultValue={occurredTime}
          />
        </FormField>
        <FormField label={translateForm("severity")} htmlFor="severity">
          {(controlProps) => (
            <Select name="severity" defaultValue={severity}>
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INCIDENT_SEVERITIES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {translate(`severity.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translateForm("student")} htmlFor="studentId">
          {(controlProps) => (
            <Select name="studentId" defaultValue={studentId || INCIDENT_NONE}>
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INCIDENT_NONE}>
                  {translateForm("noStudent")}
                </SelectItem>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.name}
                    {student.inactive
                      ? ` ${translateStudentsForm("inactive")}`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField label={translateForm("location")} htmlFor="locationId">
          {(controlProps) => (
            <Select
              name="locationId"
              defaultValue={locationId || INCIDENT_NONE}
            >
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INCIDENT_NONE}>
                  {translateForm("noLocation")}
                </SelectItem>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                    {location.inactive
                      ? ` ${translateStudentsForm("inactive")}`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      </div>
      <FormField label={translateForm("what")} htmlFor="description">
        <Textarea
          id="description"
          name="description"
          dir="auto"
          rows={4}
          defaultValue={description}
          required
        />
      </FormField>
      <FormField label={translateForm("injury")} htmlFor="injuryDescription">
        <Textarea
          id="injuryDescription"
          name="injuryDescription"
          dir="auto"
          rows={2}
          defaultValue={injuryDescription}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translateForm("treatment")} htmlFor="treatmentGiven">
          <Input
            id="treatmentGiven"
            name="treatmentGiven"
            dir="auto"
            defaultValue={treatmentGiven}
          />
        </FormField>
        <label className="flex w-fit items-center gap-2 self-end text-sm">
          <Checkbox
            name="medicalAttentionRequired"
            defaultChecked={medicalAttentionRequired}
          />
          {translateForm("medical")}
        </label>
      </div>
      <FormField label={translateForm("actions")} htmlFor="actionsTaken">
        <Textarea
          id="actionsTaken"
          name="actionsTaken"
          dir="auto"
          rows={2}
          defaultValue={actionsTaken}
        />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {state && "ok" in state && state.ok && state.message ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <div className="border-border/60 flex justify-end border-t pt-4">
        <SubmitButton
          type="submit"
          pending={isPending}
          disabled={isPending}
          icon={<Save aria-hidden="true" className="size-4" />}
        >
          {isPending ? translateEdit("saving") : translateEdit("save")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
