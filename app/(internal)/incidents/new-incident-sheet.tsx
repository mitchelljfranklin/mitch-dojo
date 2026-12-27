"use client";

import { useActionState, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Plus, X } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  type IncidentActionState,
  createIncidentAction,
} from "@/lib/actions/incidents";
import { INCIDENT_NONE, INCIDENT_SEVERITIES } from "@/lib/schemas/incident";

type Option = { id: string; name: string };

function todayIsoDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    .toISOString()
    .slice(0, 10);
}

function NewIncidentForm({
  students,
  locations,
  onClose,
}: {
  students: Option[];
  locations: Option[];
  onClose: () => void;
}) {
  const translate = useTranslations("Incidents");
  const translateForm = useTranslations("Incidents.form");
  const translateNew = useTranslations("Incidents.new");
  const [state, formAction, isPending] = useActionState<
    IncidentActionState,
    FormData
  >(createIncidentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <FormField label={translateForm("title")} htmlFor="incident-title">
        <Input
          id="incident-title"
          name="title"
          dir="auto"
          required
          maxLength={120}
          placeholder={translateForm("titlePlaceholder")}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label={translateForm("date")} htmlFor="incident-occurredAt">
          <Input
            id="incident-occurredAt"
            name="occurredAt"
            type="date"
            required
            defaultValue={todayIsoDate()}
          />
        </FormField>
        <FormField
          label={translateForm("time")}
          htmlFor="incident-occurredTime"
        >
          <Input id="incident-occurredTime" name="occurredTime" type="time" />
        </FormField>
        <FormField
          label={translateForm("severity")}
          htmlFor="incident-severity"
        >
          {(controlProps) => (
            <Select name="severity" defaultValue="MINOR">
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INCIDENT_SEVERITIES.map((severity) => (
                  <SelectItem key={severity} value={severity}>
                    {translate(`severity.${severity}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translateForm("student")} htmlFor="incident-student">
          {(controlProps) => (
            <Select name="studentId" defaultValue={INCIDENT_NONE}>
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INCIDENT_NONE}>
                  {translateForm("noStudent")}
                </SelectItem>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    <span dir="auto">{student.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <FormField
          label={translateForm("location")}
          htmlFor="incident-location"
        >
          {(controlProps) => (
            <Select name="locationId" defaultValue={INCIDENT_NONE}>
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={INCIDENT_NONE}>
                  {translateForm("noLocation")}
                </SelectItem>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    <span dir="auto">{location.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
      </div>
      <FormField label={translateForm("what")} htmlFor="incident-description">
        <Textarea
          id="incident-description"
          name="description"
          dir="auto"
          rows={4}
          required
        />
      </FormField>
      <FormField label={translateForm("injury")} htmlFor="incident-injury">
        <Textarea
          id="incident-injury"
          name="injuryDescription"
          dir="auto"
          rows={2}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={translateForm("treatment")}
          htmlFor="incident-treatment"
        >
          <Input id="incident-treatment" name="treatmentGiven" dir="auto" />
        </FormField>
        <label className="flex w-fit items-center gap-2 self-end text-sm">
          <Checkbox name="medicalAttentionRequired" />
          {translateForm("medical")}
        </label>
      </div>
      <FormField label={translateForm("actions")} htmlFor="incident-actions">
        <Textarea
          id="incident-actions"
          name="actionsTaken"
          dir="auto"
          rows={2}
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
          <Button type="button" onClick={onClose}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translateNew("done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            icon={<Plus aria-hidden="true" className="size-4" />}
          >
            {isPending ? translateNew("saving") : translateNew("submit")}
          </SubmitButton>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
          {translateNew("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

export function NewIncidentSheet({
  students,
  locations,
}: {
  students: Option[];
  locations: Option[];
}) {
  const translateNew = useTranslations("Incidents.new");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const newParam = searchParams.get("new") === "1";

  const clearNewParam = useCallback(() => {
    if (!newParam) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("new");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }, [newParam, pathname, router, searchParams]);

  useEffect(() => {
    if (newParam) setOpen(true);
  }, [newParam, setOpen]);

  const closeSheet = useCallback(() => {
    close();
    clearNewParam();
  }, [clearNewParam, close]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      onOpenChange(next);
      if (!next) clearNewParam();
    },
    [clearNewParam, onOpenChange],
  );

  return (
    <>
      <Button ref={triggerRef} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" className="size-4" />
        {translateNew("button")}
      </Button>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{translateNew("title")}</SheetTitle>
            <SheetDescription>{translateNew("description")}</SheetDescription>
          </SheetHeader>
          <NewIncidentForm
            key={open ? "open" : "closed"}
            students={students}
            locations={locations}
            onClose={closeSheet}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
