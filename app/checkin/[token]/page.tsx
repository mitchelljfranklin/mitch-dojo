import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SectionCard } from "@/components/section-card";
import { getClientIp } from "@/lib/client-ip";
import {
  getCheckinPageData,
  getLocationIdByCheckinToken,
} from "@/lib/db/checkin";
import { rateLimit } from "@/lib/rate-limit";

import { CheckinRoster } from "./checkin-roster";
import { KioskToggle } from "./kiosk-toggle";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Checkin");
  return {
    title: translate("metaTitle"),
    robots: { index: false, follow: false },
  };
}

const CHECKIN_PAGE_LOADS_PER_MIN = 30;

type CheckinPageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function CheckinPage({
  params,
  searchParams,
}: CheckinPageProps) {
  const { token } = await params;
  const query = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Checkin");

  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("checkin-page", clientIp, CHECKIN_PAGE_LOADS_PER_MIN)) {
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
                {translate("rateLimitedTitle")}
              </h1>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {translate("rateLimitedDescription")}
              </p>
            </div>
          }
        >
          <></>
        </SectionCard>
      </main>
    );
  }

  const locationId = await getLocationIdByCheckinToken(token);
  if (!locationId) {
    notFound();
  }

  const { locationName, sessions } = await getCheckinPageData(locationId);
  const kiosk = query.kiosk === "1";

  return (
    // Kiosk mode drops the brand chrome and goes edge-to-edge so the roster
    // fills a front-desk tablet.
    <main
      id="main-content"
      className={
        kiosk
          ? "flex min-h-svh flex-col gap-6 p-4 sm:p-6 lg:p-8"
          : "mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-4 p-4 sm:p-6 lg:p-8"
      }
    >
      <div
        className={
          kiosk
            ? "flex items-center justify-end gap-2"
            : "flex flex-wrap items-center justify-between gap-3"
        }
      >
        {kiosk ? null : <BrandMark />}
        <div className="flex flex-wrap items-center gap-2">
          <LocaleSwitcher />
          <KioskToggle kiosk={kiosk} />
        </div>
      </div>
      <div className="text-center">
        <h1
          className={
            kiosk
              ? "text-3xl font-semibold tracking-tight sm:text-4xl"
              : "text-2xl font-semibold tracking-tight sm:text-3xl"
          }
        >
          {translate("title", { location: locationName ?? "" })}
        </h1>
        <p
          className={
            kiosk
              ? "text-muted-foreground mt-2 text-base"
              : "text-muted-foreground mt-1 text-sm sm:text-base"
          }
        >
          {translate("subtitle")}
        </p>
      </div>

      {query.error === "suspended" ? (
        <SectionCard
          flush
          className="border-destructive/40 mb-4"
          title={translate("suspendedTitle")}
          description={translate("suspendedDescription")}
        >
          <></>
        </SectionCard>
      ) : null}

      {query.error === "agreements" ? (
        <SectionCard
          flush
          className="border-destructive/40 mb-4"
          title={translate("agreementsTitle")}
          description={translate("agreementsDescription")}
        >
          <></>
        </SectionCard>
      ) : null}

      {sessions.length === 0 ? (
        <SectionCard
          flush
          title={translate("noClassesTitle")}
          description={translate("noClassesDescription")}
        >
          <></>
        </SectionCard>
      ) : (
        <div
          className={
            kiosk
              ? "grid flex-1 content-start gap-6 lg:grid-cols-2"
              : "flex flex-col gap-4"
          }
        >
          {sessions.map((session) => (
            <SectionCard
              key={session.id}
              title={session.courseName}
              titleClassName={
                kiosk ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"
              }
              description={
                <span
                  className={
                    kiosk
                      ? "flex flex-wrap items-center gap-x-2 gap-y-1 text-base"
                      : "flex flex-wrap items-center gap-x-2 gap-y-1"
                  }
                >
                  <span
                    className={
                      kiosk
                        ? "font-mono text-sm tabular-nums"
                        : "font-mono text-xs tabular-nums"
                    }
                  >
                    {session.startTime}–{session.endTime}
                  </span>
                  {session.trainerName ? (
                    <span dir="auto"> · {session.trainerName}</span>
                  ) : null}
                </span>
              }
            >
              <p
                className={
                  kiosk
                    ? "text-muted-foreground mb-4 text-sm"
                    : "text-muted-foreground mb-3 text-xs"
                }
              >
                {translate("tapToCheckIn")}
              </p>
              <CheckinRoster
                token={token}
                sessionId={session.id}
                kiosk={kiosk}
                students={session.students}
              />
              {locationName ? (
                <p
                  className={
                    kiosk
                      ? "text-muted-foreground border-border/60 mt-5 border-t pt-4 text-sm"
                      : "text-muted-foreground border-border/60 mt-4 border-t pt-3 text-xs"
                  }
                >
                  {translate("notOnList", {
                    location: locationName,
                    discipline: session.disciplineName,
                  })}
                </p>
              ) : null}
            </SectionCard>
          ))}
        </div>
      )}
    </main>
  );
}
