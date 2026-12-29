import type { Metadata } from "next";
import { headers } from "next/headers";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  MapPin,
  UserRound,
} from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { InfoCallout } from "@/components/info-callout";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SectionCard } from "@/components/section-card";
import { Button } from "@/components/ui/button";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { listBookableOptions, listBookableSessions } from "@/lib/db/trials";
import { getAppearanceSettings } from "@/lib/settings";

import { BookingForm } from "./booking-form";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Book");
  return { title: translate("metaTitle") };
}

const BOOKING_PAGE_LOADS_PER_MIN = 20;

const BOOKING_ERROR_CODES = [
  "rate",
  "invalid",
  "contact",
  "exists",
  "full",
] as const;

type BookingErrorCode = (typeof BOOKING_ERROR_CODES)[number];

function isBookingErrorCode(
  value: string | undefined,
): value is BookingErrorCode {
  return BOOKING_ERROR_CODES.some((code) => code === value);
}

type BookPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function BookPage({ searchParams }: BookPageProps) {
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Book");
  const formatter = await getFormatter();

  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("booking-page", clientIp, BOOKING_PAGE_LOADS_PER_MIN)) {
    return (
      <main
        className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center p-6"
        id="main-content"
      >
        <SectionCard
          flush
          header={
            <div className="border-border/60 border-b px-6 py-4">
              <h1 className="text-lg font-semibold tracking-tight">
                {translate("tooManyRequestsTitle")}
              </h1>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {translate("tooManyRequestsDescription")}
              </p>
            </div>
          }
        >
          <></>
        </SectionCard>
      </main>
    );
  }

  const [{ locations, disciplines }, sessions, appearance] = await Promise.all([
    listBookableOptions(),
    listBookableSessions(),
    getAppearanceSettings(),
  ]);

  const errorCode = isBookingErrorCode(query.error) ? query.error : undefined;
  const isBooked = query.booked === "1";
  const bookedClassId =
    query.class && /^[A-Za-z0-9_-]+$/.test(query.class) ? query.class : null;
  const bookedSession =
    isBooked && bookedClassId
      ? (sessions.find((session) => session.id === bookedClassId) ?? null)
      : null;
  // Display-only receipt flag (a hand-edited URL can show the note early; it
  // never changes data or sends mail).
  const confirmationEmailSent = isBooked && query.confirmEmail === "1";

  return (
    <main className="mx-auto w-full max-w-4xl p-4 sm:p-6" id="main-content">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <BrandMark />
        <LocaleSwitcher />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start">
        <SectionCard>
          <div className="flex flex-col gap-3">
            <div className="bg-primary/10 text-primary-text grid size-10 place-items-center rounded-xl">
              <CalendarDays className="size-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight" dir="auto">
              {appearance.bookingHeadline}
            </h1>
            <p
              className="text-muted-foreground text-sm leading-relaxed"
              dir="auto"
            >
              {appearance.bookingDescription}
            </p>
          </div>
        </SectionCard>

        <div className="flex min-w-0 flex-col gap-4">
          {isBooked ? (
            <SectionCard
              className="border-success/40"
              title={translate("bookedTitle")}
              description={translate("bookedDescription")}
            >
              <div className="flex flex-col gap-4">
                {bookedSession ? (
                  <div className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                    <p
                      className="flex items-center gap-2 font-medium"
                      dir="auto"
                    >
                      <CheckCircle2
                        className="text-success-text size-4 shrink-0"
                        aria-hidden="true"
                      />
                      {bookedSession.courseName}
                    </p>
                    <p
                      className="flex items-center gap-1.5 tabular-nums"
                      dir="auto"
                    >
                      <CalendarDays
                        className="text-muted-foreground size-4 shrink-0"
                        aria-hidden="true"
                      />
                      {formatter.dateTime(
                        new Date(`${bookedSession.date}T00:00:00Z`),
                        {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          timeZone: "UTC",
                        },
                      )}{" "}
                      · {bookedSession.startTime}–{bookedSession.endTime}
                    </p>
                    <p
                      className="text-muted-foreground flex items-center gap-1.5 text-xs"
                      dir="auto"
                    >
                      <MapPin
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      {bookedSession.locationName}
                      {bookedSession.trainerName
                        ? ` · ${bookedSession.trainerName}`
                        : ""}
                    </p>
                    <div className="mt-1">
                      <Button asChild size="sm" variant="outline">
                        <a
                          href={`/api/book/calendar?session=${encodeURIComponent(bookedSession.id)}`}
                          download
                        >
                          <CalendarDays className="size-4" aria-hidden="true" />
                          {translate("addToCalendar")}
                        </a>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {translate("bookedNoClass")}
                  </p>
                )}
                {confirmationEmailSent ? (
                  <InfoCallout tone="info">
                    {translate("confirmationEmailSent")}
                  </InfoCallout>
                ) : null}
                <div className="border-border/60 flex flex-col gap-2 border-t pt-4 text-sm">
                  <p className="text-muted-foreground flex items-start gap-2">
                    <UserRound
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    {translate("portalNote")}
                  </p>
                  <div>
                    <Button asChild size="sm" variant="outline">
                      <a href="/portal">
                        <ExternalLink className="size-4" aria-hidden="true" />
                        {translate("portalLink")}
                      </a>
                    </Button>
                  </div>
                </div>
              </div>
            </SectionCard>
          ) : null}
          {query.error ? (
            <SectionCard
              flush
              className="border-destructive/40"
              title={translate("errorTitle")}
              description={
                errorCode
                  ? translate(`errors.${errorCode}`)
                  : translate("errorFallback")
              }
            >
              <></>
            </SectionCard>
          ) : null}

          <SectionCard>
            {locations.length === 0 || disciplines.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {translate("unavailable")}
              </p>
            ) : (
              <BookingForm
                locations={locations}
                disciplines={disciplines}
                sessions={sessions}
              />
            )}
          </SectionCard>
        </div>
      </div>
    </main>
  );
}
