"use client";

import {
  useActionState,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Info,
  Plus,
  ShieldAlert,
  UserRound,
  X,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { InfoCallout } from "@/components/info-callout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import {
  type IncidentActionState,
  createIncidentAction,
} from "@/lib/actions/incidents";
import {
  INCIDENT_NONE,
  INCIDENT_SEVERITIES,
  type IncidentSeverityValue,
} from "@/lib/schemas/incident";
import { localeDirection } from "@/lib/i18n/config";
import { cn, incidentSeverityTintClass } from "@/lib/utils";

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
  reportedByName,
  onClose,
}: {
  students: Option[];
  locations: Option[];
  reportedByName: string;
  onClose: () => void;
}) {
  const translate = useTranslations("Incidents");
  const translateForm = useTranslations("Incidents.form");
  const translateNew = useTranslations("Incidents.new");
  const isRtl = localeDirection(useLocale()) === "rtl";
  const [state, formAction, isPending] = useActionState<
    IncidentActionState,
    FormData
  >(createIncidentAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const [severity, setSeverity] = useState<IncidentSeverityValue>("MINOR");
  const [medicalAttention, setMedicalAttention] = useState(false);
  const severityButtonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  function handleSeverityKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const forwardKey = isRtl ? "ArrowLeft" : "ArrowRight";
    const backwardKey = isRtl ? "ArrowRight" : "ArrowLeft";
    let nextIndex: number | null = null;
    if (event.key === forwardKey || event.key === "ArrowDown") {
      nextIndex = (index + 1) % INCIDENT_SEVERITIES.length;
    } else if (event.key === backwardKey || event.key === "ArrowUp") {
      nextIndex =
        (index - 1 + INCIDENT_SEVERITIES.length) % INCIDENT_SEVERITIES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = INCIDENT_SEVERITIES.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    setSeverity(INCIDENT_SEVERITIES[nextIndex]!);
    severityButtonsRef.current[nextIndex]?.focus();
  }

  return (
    <ActionForm
      action={formAction}
      className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
    >
      <FormField
        label={translateForm("title")}
        htmlFor="incident-title"
        helpText={translateForm("titleHelp")}
      >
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
        <FormField
          label={translateForm("date")}
          htmlFor="incident-occurredAt"
          helpText={translateForm("dateHelp")}
        >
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
          label={translateForm("reportedBy")}
          htmlFor="incident-reported-by"
          helpText={translateForm("reportedByHelp")}
        >
          {(controlProps) => (
            <div className="relative">
              <UserRound
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
              />
              <Input
                {...controlProps}
                readOnly
                value={reportedByName}
                className="ps-9"
              />
            </div>
          )}
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={translateForm("student")}
          htmlFor="incident-student"
          helpText={translateForm("studentHint")}
        >
          {(controlProps) => (
            <Combobox
              name="studentId"
              value={INCIDENT_NONE}
              options={[
                { id: INCIDENT_NONE, label: translateForm("noStudent") },
                ...students.map((student) => ({
                  id: student.id,
                  label: student.name,
                })),
              ]}
              placeholder={translateForm("student")}
              emptyText={translateForm("noStudent")}
              {...controlProps}
            />
          )}
        </FormField>
        <FormField
          label={translateForm("location")}
          htmlFor="incident-location"
          helpText={translateForm("locationHint")}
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

      <div className="flex flex-col gap-2">
        <input type="hidden" name="severity" value={severity} />
        <p className="text-sm font-medium" id="incident-severity-label">
          {translateForm("severity")}
        </p>
        <p className="text-muted-foreground text-xs">
          {translateForm("severityHint")}
        </p>
        <div
          role="radiogroup"
          aria-labelledby="incident-severity-label"
          className="grid gap-2 sm:grid-cols-3"
        >
          {INCIDENT_SEVERITIES.map((value, index) => {
            const selected = severity === value;
            return (
              <button
                key={value}
                ref={(node) => {
                  severityButtonsRef.current[index] = node;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setSeverity(value)}
                onKeyDown={(event) => handleSeverityKeyDown(event, index)}
                className={cn(
                  "focus-visible:ring-ring/50 rounded-xl border p-3 text-start text-sm outline-none focus-visible:ring-2",
                  selected
                    ? cn("border-transparent", incidentSeverityTintClass(value))
                    : "hover:bg-accent/40",
                )}
              >
                <span className="block font-medium">
                  {translate(`severity.${value}`)}
                </span>
                <span className="text-muted-foreground mt-0.5 block text-xs">
                  {translateForm(`severityDescriptions.${value}`)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <FormField label={translateForm("what")} htmlFor="incident-description">
        <Textarea
          id="incident-description"
          name="description"
          dir="auto"
          rows={4}
          required
          placeholder={translateForm("whatPlaceholder")}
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
        <label
          className={cn(
            "flex items-start gap-2 self-end rounded-xl border p-3 text-sm",
            medicalAttention && "border-warning/40 bg-warning/10",
          )}
        >
          <Checkbox
            name="medicalAttentionRequired"
            aria-label={translateForm("medical")}
            checked={medicalAttention}
            onCheckedChange={(checked) => setMedicalAttention(checked === true)}
            className="mt-0.5"
          />
          <span>
            <span
              className={cn(
                "block font-medium",
                medicalAttention && "text-warning-text",
              )}
            >
              {translateForm("medical")}
            </span>
            <span className="text-muted-foreground block text-xs">
              {translateForm("medicalHint")}
            </span>
          </span>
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

      <InfoCallout
        tone="info"
        title={translateForm("whatHappensTitle")}
        icon={<Info className="size-4" />}
      >
        {translateForm("whatHappensBody")}
      </InfoCallout>
      <InfoCallout
        tone="warning"
        title={translateForm("phiReminderTitle")}
        icon={<ShieldAlert className="size-4" />}
      >
        {translateForm("phiReminderBody")}
      </InfoCallout>

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {saved && state && "message" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message} {translateNew("savedHint")}
        </p>
      ) : null}
      <div className="bg-background sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translateNew("cancel")}
        </Button>
        {saved ? (
          <Button type="button" onClick={closeSheet}>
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
      </div>
    </ActionForm>
  );
}

export function NewIncidentSheet({
  students,
  locations,
  reportedByName,
}: {
  students: Option[];
  locations: Option[];
  reportedByName: string;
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
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{translateNew("title")}</SheetTitle>
            <SheetDescription>{translateNew("description")}</SheetDescription>
          </SheetHeader>
          <NewIncidentForm
            key={open ? "open" : "closed"}
            students={students}
            locations={locations}
            reportedByName={reportedByName}
            onClose={closeSheet}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}
