"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { useFormatter, useTranslations } from "next-intl";
import { CalendarDays } from "lucide-react";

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
import type { BookableSession } from "@/lib/db/trials";
import {
  GUARDIAN_RELATIONSHIPS,
  type GuardianRelationship,
} from "@/lib/schemas/student";
import { submitBookingAction } from "./actions";

type BookingFormProps = {
  locations: { id: string; name: string }[];
  disciplines: { id: string; name: string }[];
  sessions: BookableSession[];
};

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

export function BookingForm(props: BookingFormProps) {
  return (
    <form action={submitBookingAction} className="relative">
      <BookingFormFields {...props} />
    </form>
  );
}

function BookingFormFields({
  locations,
  disciplines,
  sessions,
}: BookingFormProps) {
  const { pending } = useFormStatus();
  const translate = useTranslations("Book.form");
  const formatter = useFormatter();
  const [locationId, setLocationId] = useState("");
  const [disciplineId, setDisciplineId] = useState("");
  const [bookingFor, setBookingFor] = useState<"adult" | "child">("adult");
  const forChild = bookingFor === "child";

  const matchingSessions = useMemo(
    () =>
      sessions.filter(
        (session) =>
          (!locationId || session.locationId === locationId) &&
          (!disciplineId || session.disciplineId === disciplineId),
      ),
    [sessions, locationId, disciplineId],
  );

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

        <FormField label={translate("whoFor")} htmlFor="booking-for">
          {(controlProps) => (
            <Select
              name="bookingFor"
              defaultValue="adult"
              onValueChange={(value) =>
                setBookingFor(value as "adult" | "child")
              }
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
            />
          </FormField>
        </div>

        {forChild ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={translate("guardianName")} htmlFor="guardianName">
              <Input
                id="guardianName"
                name="guardianName"
                dir="auto"
                maxLength={60}
              />
            </FormField>
            <FormField
              label={translate("guardianRelationship")}
              htmlFor="guardianRelationship"
            >
              <select
                id="guardianRelationship"
                name="guardianRelationship"
                defaultValue=""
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
          />
        </FormField>
        <p className="text-muted-foreground text-xs">
          {forChild
            ? translate("contactNoteChild")
            : translate("contactNoteAdult")}
        </p>

        <FormField label={translate("location")} htmlFor="booking-location">
          {(controlProps) => (
            <Select name="locationId" required onValueChange={setLocationId}>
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
        <FormField label={translate("martialArt")} htmlFor="booking-discipline">
          {(controlProps) => (
            <Select
              name="disciplineId"
              required
              onValueChange={setDisciplineId}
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
        <FormField
          label={translate("preferredClass")}
          htmlFor="booking-session"
          helpText={translate("sessionNote")}
        >
          {(controlProps) => (
            <Select name="session" defaultValue="">
              <SelectTrigger {...controlProps}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{translate("noPreference")}</SelectItem>
                {matchingSessions.map((session) => {
                  const dateLabel = formatter.dateTime(
                    new Date(`${session.date}T00:00:00Z`),
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    },
                  );
                  const label = session.full
                    ? translate("classOptionFull", {
                        courseName: session.courseName,
                        date: dateLabel,
                        time: session.startTime,
                      })
                    : translate("classOption", {
                        courseName: session.courseName,
                        date: dateLabel,
                        time: session.startTime,
                      });
                  return (
                    <SelectItem
                      key={session.id}
                      value={`${session.id}|${session.courseName}|${session.date}|${session.startTime}`}
                      disabled={session.full}
                    >
                      {label}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
        </FormField>

        <SubmitButton
          type="submit"
          size="lg"
          pending={pending}
          icon={<CalendarDays className="size-4" aria-hidden="true" />}
        >
          {pending ? translate("submitting") : translate("submit")}
        </SubmitButton>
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
