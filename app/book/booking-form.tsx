"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useFormStatus } from "react-dom";
import { useFormatter, useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  MapPin,
  UserRound,
} from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Stepper, StepperItem, StepperList } from "@/components/ui/stepper";
import type { BookableSession } from "@/lib/db/trials";
import {
  GUARDIAN_RELATIONSHIPS,
  type GuardianRelationship,
} from "@/lib/schemas/student";
import { cn } from "@/lib/utils";
import { submitBookingAction } from "./actions";

type BookingFormProps = {
  locations: { id: string; name: string }[];
  disciplines: { id: string; name: string }[];
  sessions: BookableSession[];
};

type StepValue = "class" | "details" | "review";

const STEPS: Array<{ value: StepValue; labelKey: string }> = [
  { value: "class", labelKey: "stepClass" },
  { value: "details", labelKey: "stepDetails" },
  { value: "review", labelKey: "stepReview" },
];

// Stored relationship values stay in English; only the option label is
// translated, so changing language never changes the saved data.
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

function sessionValueFor(session: BookableSession): string {
  return `${session.id}|${session.courseName}|${session.date}|${session.startTime}`;
}

export function BookingForm(props: BookingFormProps) {
  const [step, setStep] = useState<StepValue>("class");
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      action={submitBookingAction}
      onSubmit={(event) => {
        if (step !== "review") event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          step !== "review" &&
          event.target instanceof HTMLInputElement
        ) {
          event.preventDefault();
        }
      }}
      className="relative"
    >
      <BookingFormFields
        {...props}
        step={step}
        onStepChange={setStep}
        formRef={formRef}
      />
    </form>
  );
}

type BookingFormFieldsProps = BookingFormProps & {
  step: StepValue;
  onStepChange: (step: StepValue) => void;
  formRef: RefObject<HTMLFormElement | null>;
};

function BookingFormFields({
  locations,
  disciplines,
  sessions,
  step,
  onStepChange: setStep,
  formRef,
}: BookingFormFieldsProps) {
  const { pending } = useFormStatus();
  const translate = useTranslations("Book.form");
  const formatter = useFormatter();

  const [locationId, setLocationId] = useState("");
  const [disciplineId, setDisciplineId] = useState("");
  const [sessionValue, setSessionValue] = useState("");
  const [bookingFor, setBookingFor] = useState<"adult" | "child">("adult");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [stepError, setStepError] = useState<string | null>(null);
  const stepHeadingRefs = useRef<Record<StepValue, HTMLHeadingElement | null>>({
    class: null,
    details: null,
    review: null,
  });
  const previousStepRef = useRef(step);

  useEffect(() => {
    if (previousStepRef.current === step) return;
    previousStepRef.current = step;
    stepHeadingRefs.current[step]?.focus();
  }, [step]);

  const forChild = bookingFor === "child";
  const stepIndex = STEPS.findIndex((item) => item.value === step);

  const matchingSessions = useMemo(
    () =>
      sessions.filter(
        (session) =>
          (!locationId || session.locationId === locationId) &&
          (!disciplineId || session.disciplineId === disciplineId),
      ),
    [sessions, locationId, disciplineId],
  );

  const selectedSession = useMemo(
    () =>
      sessionValue
        ? (sessions.find(
            (session) => sessionValueFor(session) === sessionValue,
          ) ?? null)
        : null,
    [sessions, sessionValue],
  );

  function clearSessionIfMismatched(
    nextLocationId: string,
    nextDisciplineId: string,
  ) {
    if (!sessionValue) return;
    const current = sessions.find(
      (session) => sessionValueFor(session) === sessionValue,
    );
    if (
      !current ||
      (nextLocationId && current.locationId !== nextLocationId) ||
      (nextDisciplineId && current.disciplineId !== nextDisciplineId)
    ) {
      setSessionValue("");
    }
  }

  const matchingFullCount = matchingSessions.filter(
    (session) => session.full,
  ).length;
  const allMatchingFull =
    matchingSessions.length > 0 &&
    matchingFullCount === matchingSessions.length;

  const formatSessionDate = (date: string) =>
    formatter.dateTime(new Date(`${date}T00:00:00Z`), {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

  function goToDetails() {
    if (!locationId || !disciplineId) {
      setStepError(translate("chooseOptionsFirst"));
      (locationId
        ? document.getElementById("booking-discipline")
        : document.getElementById("booking-location")
      )?.focus();
      return;
    }
    setStepError(null);
    setStep("details");
  }

  function goToReview() {
    const form = formRef.current;
    const firstNameControl =
      form?.querySelector<HTMLInputElement>("#firstName");
    const lastNameControl = form?.querySelector<HTMLInputElement>("#lastName");
    const emailControl =
      form?.querySelector<HTMLInputElement>("#booking-email");
    const phoneControl =
      form?.querySelector<HTMLInputElement>("#booking-phone");

    if (!firstName.trim() || !lastName.trim()) {
      setStepError(translate("detailsRequired"));
      (firstName.trim() ? lastNameControl : firstNameControl)?.focus();
      return;
    }
    for (const control of [
      firstNameControl,
      lastNameControl,
      emailControl,
      phoneControl,
    ]) {
      if (control && !control.checkValidity()) {
        control.reportValidity();
        return;
      }
    }
    if (!email.trim() && !phone.trim()) {
      setStepError(translate("detailsError"));
      emailControl?.focus();
      return;
    }
    setStepError(null);
    setStep("review");
  }

  const stepErrorAlert = stepError ? (
    <p className="text-destructive-text text-sm" role="alert">
      {stepError}
    </p>
  ) : null;

  const locationName =
    locations.find((location) => location.id === locationId)?.name ?? "";
  const disciplineName =
    disciplines.find((discipline) => discipline.id === disciplineId)?.name ??
    "";

  return (
    <>
      <fieldset
        disabled={pending}
        aria-busy={pending}
        className="m-0 flex flex-col gap-4 border-0 p-0"
      >
        {/* Honeypot — hidden from humans and assistive tech; bots fill it and
              are silently rejected. */}
        <div className="hidden" aria-hidden="true">
          <Label htmlFor="website">{translate("honeypotLabel")}</Label>
          <Input
            id="website"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            defaultValue=""
          />
        </div>

        <Stepper
          value={step}
          onValueChange={(nextValue) => {
            const target = STEPS.find((item) => item.value === nextValue);
            if (!target) return;
            const targetIndex = STEPS.indexOf(target);
            if (targetIndex < stepIndex) {
              setStepError(null);
              setStep(target.value);
            }
          }}
        >
          <StepperList aria-label={translate("stepLabel")}>
            {STEPS.map((item, index) => (
              <StepperItem
                key={item.value}
                value={item.value}
                completed={index < stepIndex}
                disabled={index > stepIndex}
              >
                {translate(item.labelKey)}
              </StepperItem>
            ))}
          </StepperList>
        </Stepper>

        <div hidden={step !== "class"} className="flex flex-col gap-4">
          <h2
            ref={(node) => {
              stepHeadingRefs.current.class = node;
            }}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            {translate("stepClassTitle")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={translate("location")} htmlFor="booking-location">
              {(controlProps) => (
                <Select
                  name="locationId"
                  required
                  value={locationId}
                  onValueChange={(value) => {
                    setStepError(null);
                    setLocationId(value);
                    clearSessionIfMismatched(value, disciplineId);
                  }}
                >
                  <SelectTrigger {...controlProps}>
                    <SelectValue placeholder={translate("chooseLocation")} />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((location) => (
                      <SelectItem key={location.id} value={location.id}>
                        {location.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField
              label={translate("martialArt")}
              htmlFor="booking-discipline"
            >
              {(controlProps) => (
                <Select
                  name="disciplineId"
                  required
                  value={disciplineId}
                  onValueChange={(value) => {
                    setStepError(null);
                    setDisciplineId(value);
                    clearSessionIfMismatched(locationId, value);
                  }}
                >
                  <SelectTrigger {...controlProps}>
                    <SelectValue placeholder={translate("chooseMartialArt")} />
                  </SelectTrigger>
                  <SelectContent>
                    {disciplines.map((discipline) => (
                      <SelectItem key={discipline.id} value={discipline.id}>
                        {discipline.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          </div>

          <input type="hidden" name="session" value={sessionValue} />

          <div className="flex flex-col gap-2">
            <div>
              <h3 className="text-sm font-semibold">
                {translate("classSectionTitle")}
              </h3>
              <p className="text-muted-foreground text-xs">
                {translate("classSectionHint")}
              </p>
            </div>
            {!locationId || !disciplineId ? (
              <p className="text-muted-foreground text-sm">
                {translate("chooseOptionsFirst")}
              </p>
            ) : matchingSessions.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("noMatchingSessions")}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {allMatchingFull ? (
                  <InfoCallout tone="warning">
                    {translate("allFull")}
                  </InfoCallout>
                ) : null}
                <div
                  role="group"
                  aria-label={translate("classSectionTitle")}
                  className="flex flex-col gap-2"
                >
                  {matchingSessions.map((session) => {
                    const selected = selectedSession?.id === session.id;
                    const spotsLabel = session.full
                      ? translate("fullLabel")
                      : session.remainingSpots === null
                        ? translate("spotsAvailable")
                        : translate("spotsLeft", {
                            count: session.remainingSpots,
                          });
                    return (
                      <button
                        key={session.id}
                        type="button"
                        disabled={session.full || pending}
                        aria-pressed={selected}
                        onClick={() =>
                          setSessionValue(
                            selected ? "" : sessionValueFor(session),
                          )
                        }
                        className={cn(
                          "focus-visible:ring-ring/50 flex w-full flex-col gap-1 rounded-lg border p-3 text-start text-sm transition-colors outline-none focus-visible:ring-2",
                          selected
                            ? "border-primary bg-primary/5"
                            : "border-border/70 hover:bg-muted/50",
                          session.full &&
                            "text-muted-foreground bg-muted/30 cursor-not-allowed",
                        )}
                      >
                        <span className="flex flex-wrap items-start justify-between gap-2">
                          <span className="font-medium" dir="auto">
                            {session.courseName} ·{" "}
                            {formatSessionDate(session.date)}
                          </span>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-xs font-normal",
                              selected
                                ? "bg-primary/10 text-primary-text"
                                : session.full
                                  ? "bg-muted text-muted-foreground"
                                  : "bg-info/10 text-info-text",
                            )}
                          >
                            {selected ? (
                              <CheckCircle2
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            ) : null}
                            {selected
                              ? translate("selectedLabel")
                              : session.full
                                ? translate("fullLabel")
                                : translate("selectLabel")}
                          </Badge>
                        </span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {session.startTime}–{session.endTime} ·{" "}
                          {session.trainerName ?? translate("coachTbd")}
                        </span>
                        <span
                          className={cn(
                            "text-xs",
                            session.full
                              ? "text-destructive-text"
                              : "text-muted-foreground",
                          )}
                        >
                          {spotsLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {matchingFullCount > 0 && !allMatchingFull ? (
                  <p className="text-muted-foreground text-xs">
                    {translate("fullExplain")}
                  </p>
                ) : null}
              </div>
            )}
            <button
              type="button"
              aria-pressed={sessionValue === ""}
              onClick={() => setSessionValue("")}
              className={cn(
                "focus-visible:ring-ring/50 mt-1 flex w-full flex-col gap-0.5 rounded-lg border border-dashed p-3 text-start text-sm outline-none focus-visible:ring-2",
                sessionValue === ""
                  ? "border-primary bg-primary/5"
                  : "border-border/70 hover:bg-muted/50",
              )}
            >
              <span className="font-medium">
                {translate("noPreferenceTitle")}
              </span>
              <span className="text-muted-foreground text-xs">
                {translate("noPreferenceHint")}
              </span>
            </button>
          </div>

          {stepErrorAlert}
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={goToDetails}
              disabled={pending}
              className="gap-2"
            >
              {translate("nextDetails")}
              <ArrowRight
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>

        <div hidden={step !== "details"} className="flex flex-col gap-4">
          <h2
            ref={(node) => {
              stepHeadingRefs.current.details = node;
            }}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            {translate("stepDetailsTitle")}
          </h2>
          <FormField label={translate("whoFor")} htmlFor="booking-for">
            {(controlProps) => (
              <Select
                name="bookingFor"
                value={bookingFor}
                onValueChange={(value) => {
                  setStepError(null);
                  setBookingFor(value as "adult" | "child");
                }}
              >
                <SelectTrigger {...controlProps}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="adult">{translate("myself")}</SelectItem>
                  <SelectItem value="child">{translate("child")}</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={`${forChild ? translate("childFirstName") : translate("firstName")} *`}
              htmlFor="firstName"
            >
              <Input
                id="firstName"
                name="firstName"
                dir="auto"
                required
                maxLength={60}
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
              />
            </FormField>
            <FormField
              label={`${forChild ? translate("childLastName") : translate("lastName")} *`}
              htmlFor="lastName"
            >
              <Input
                id="lastName"
                name="lastName"
                dir="auto"
                required
                maxLength={60}
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
              />
            </FormField>
          </div>

          {forChild ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={translate("guardianName")}
                htmlFor="guardianName"
              >
                <Input
                  id="guardianName"
                  name="guardianName"
                  dir="auto"
                  maxLength={60}
                  value={guardianName}
                  onChange={(event) => setGuardianName(event.target.value)}
                />
              </FormField>
              <FormField
                label={translate("guardianRelationship")}
                htmlFor="guardianRelationship"
              >
                <select
                  id="guardianRelationship"
                  name="guardianRelationship"
                  value={guardianRelationship}
                  onChange={(event) =>
                    setGuardianRelationship(event.target.value)
                  }
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-2"
                >
                  <option value="">{translate("preferNotToSay")}</option>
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
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={forChild ? translate("guardianEmail") : translate("email")}
              htmlFor="booking-email"
            >
              <Input
                id="booking-email"
                name="email"
                type="email"
                dir="auto"
                maxLength={120}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </FormField>
            <FormField
              label={forChild ? translate("guardianPhone") : translate("phone")}
              htmlFor="booking-phone"
            >
              <Input
                id="booking-phone"
                name="phone"
                type="tel"
                dir="auto"
                maxLength={40}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </FormField>
          </div>
          <p className="text-muted-foreground text-xs">
            {forChild
              ? translate("contactNoteChild")
              : translate("contactNoteAdult")}
          </p>

          {stepErrorAlert}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStepError(null);
                setStep("class");
              }}
              className="gap-2"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              {translate("back")}
            </Button>
            <Button
              type="button"
              onClick={goToReview}
              disabled={pending}
              className="gap-2"
            >
              {translate("nextReview")}
              <ArrowRight
                className="size-4 rtl:rotate-180"
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>

        <div hidden={step !== "review"} className="flex flex-col gap-4">
          <h2
            ref={(node) => {
              stepHeadingRefs.current.review = node;
            }}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            {translate("stepReviewTitle")}
          </h2>
          <dl className="divide-y rounded-lg border text-sm">
            <div className="flex flex-col gap-1 p-3">
              <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                {translate("reviewClass")}
              </dt>
              <dd className="flex flex-col gap-0.5">
                {selectedSession ? (
                  <>
                    <span className="font-medium" dir="auto">
                      {selectedSession.courseName}
                    </span>
                    <span className="tabular-nums" dir="auto">
                      {formatSessionDate(selectedSession.date)} ·{" "}
                      {selectedSession.startTime}–{selectedSession.endTime}
                    </span>
                    <span
                      className="text-muted-foreground flex items-center gap-1 text-xs"
                      dir="auto"
                    >
                      <MapPin className="size-3.5" aria-hidden="true" />
                      {selectedSession.locationName}
                      {selectedSession.trainerName
                        ? ` · ${selectedSession.trainerName}`
                        : ""}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">
                    {translate("reviewNoClass")}
                  </span>
                )}
                <span className="text-muted-foreground text-xs" dir="auto">
                  {locationName}
                  {disciplineName ? ` · ${disciplineName}` : ""}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-1 p-3">
              <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                {translate("reviewWho")}
              </dt>
              <dd className="flex flex-col gap-0.5">
                <span className="flex items-center gap-1.5 font-medium">
                  <UserRound
                    className="text-muted-foreground size-4"
                    aria-hidden="true"
                  />
                  <span dir="auto">
                    {firstName} {lastName}
                  </span>
                  <Badge variant="outline" className="text-xs font-normal">
                    {forChild
                      ? translate("reviewChild")
                      : translate("reviewAdult")}
                  </Badge>
                </span>
                {forChild && (guardianName || guardianRelationship) ? (
                  <span className="text-muted-foreground text-xs" dir="auto">
                    {[guardianRelationship, guardianName]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="flex flex-col gap-1 p-3">
              <dt className="text-muted-foreground tracking-label text-xs font-semibold uppercase">
                {translate("reviewContact")}
              </dt>
              <dd className="flex flex-col gap-0.5 break-words" dir="auto">
                {email ? <span>{email}</span> : null}
                {phone ? <span>{phone}</span> : null}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStepError(null);
                setStep("details");
              }}
              className="gap-2"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              {translate("back")}
            </Button>
            <SubmitButton
              type="submit"
              size="lg"
              pending={pending}
              icon={<CalendarDays className="size-4" aria-hidden="true" />}
            >
              {pending ? translate("submitting") : translate("submit")}
            </SubmitButton>
          </div>
        </div>
      </fieldset>

      {pending ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-background/90 absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-md p-6 text-center backdrop-blur-sm"
        >
          <div>
            <p className="font-medium">{translate("submitting")}</p>
            <p className="text-muted-foreground mt-1 text-sm">
              {translate("submittingHint")}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
