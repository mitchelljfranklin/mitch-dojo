import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, UserRound } from "lucide-react";

import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { SubmitButton } from "@/components/ui/submit-button";
import { SectionCard } from "@/components/section-card";
import { getClientIp } from "@/lib/client-ip";
import {
  getCheckinPageData,
  getLocationIdByCheckinToken,
} from "@/lib/db/checkin";
import { rateLimit } from "@/lib/rate-limit";

import { checkInAction } from "./actions";
import { KioskToggle } from "./kiosk-toggle";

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
  const query = await searchParams;
  const translate = await getTranslations("Checkin");

  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("checkin-page", clientIp, CHECKIN_PAGE_LOADS_PER_MIN)) {
    return (
      <div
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
      </div>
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
    <div
      id="main-content"
      className={
        kiosk
          ? "flex min-h-svh flex-col p-4"
          : "mx-auto w-full max-w-lg p-4 sm:p-6"
      }
    >
      <div
        className={
          kiosk
            ? "mb-4 flex items-center justify-end gap-2"
            : "mb-4 flex flex-wrap items-center justify-between gap-3"
        }
      >
        {kiosk ? null : <BrandMark />}
        <div className="flex flex-wrap items-center gap-2">
          <LocaleSwitcher />
          <KioskToggle kiosk={kiosk} />
        </div>
      </div>
      <div className="mb-6 text-center">
        <h1
          className={
            kiosk
              ? "text-3xl font-semibold tracking-tight"
              : "text-2xl font-semibold tracking-tight"
          }
        >
          {translate("title", { location: locationName ?? "" })}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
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
            kiosk ? "flex flex-1 flex-col gap-6" : "flex flex-col gap-4"
          }
        >
          {sessions.map((session) => (
            <SectionCard
              key={session.id}
              title={session.courseName}
              titleClassName={kiosk ? "text-2xl" : undefined}
              description={
                <>
                  <span className="font-mono text-xs tabular-nums">
                    {session.startTime}–{session.endTime}
                  </span>
                  {session.trainerName ? (
                    <span dir="auto"> · {session.trainerName}</span>
                  ) : null}
                </>
              }
            >
              <p className="text-muted-foreground mb-3 text-xs">
                {translate("tapToCheckIn")}
              </p>
              <CheckinSessionGroup
                token={token}
                sessionId={session.id}
                students={session.students}
                action={checkInAction}
                kiosk={kiosk}
                emptyLabel={translate("noStudents")}
                checkedInLabel={translate("checkedIn")}
              />
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}

function CheckinSessionGroup({
  token,
  sessionId,
  students,
  action,
  kiosk,
  emptyLabel,
  checkedInLabel,
}: {
  token: string;
  sessionId: string;
  students: { studentId: string; name: string; checkedIn: boolean }[];
  action: (formData: FormData) => Promise<void>;
  kiosk: boolean;
  emptyLabel: string;
  checkedInLabel: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {students.map((student) => (
        <form key={student.studentId} action={action}>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="sessionId" value={sessionId} />
          <input type="hidden" name="studentId" value={student.studentId} />
          <input type="hidden" name="kiosk" value={kiosk ? "1" : ""} />
          <SubmitButton
            type="submit"
            disabled={student.checkedIn}
            aria-label={
              student.checkedIn
                ? `${student.name} — ${checkedInLabel}`
                : undefined
            }
            variant={student.checkedIn ? "secondary" : "outline"}
            size={kiosk ? "lg" : "sm"}
            icon={
              student.checkedIn ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                <UserRound className="size-4" aria-hidden="true" />
              )
            }
            className={`max-w-full rounded-full border whitespace-normal transition-colors ${
              kiosk
                ? "h-auto px-6 py-4 text-xl"
                : "px-4 py-2 text-start text-sm"
            } ${
              student.checkedIn
                ? "bg-success/15 border-success/30 text-success-text disabled:opacity-100"
                : "hover:bg-accent hover:border-primary/40"
            }`}
          >
            <span dir="auto">{student.name}</span>
            {student.checkedIn ? (
              <span className="text-xs font-normal">{checkedInLabel}</span>
            ) : null}
          </SubmitButton>
        </form>
      ))}
      {students.length === 0 ? (
        <p className="text-muted-foreground text-sm">{emptyLabel}</p>
      ) : null}
    </div>
  );
}
