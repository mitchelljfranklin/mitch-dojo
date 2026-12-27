import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Award, CheckCircle2, RotateCcw, Send, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { FlashToast } from "@/components/flash-toast";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getGradingEvent } from "@/lib/db/gradings";
import {
  closeGradingEventAction,
  recordGradingOutcomeAction,
  sendGradingInvitesAction,
} from "@/lib/actions/gradings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts.gradings.event");
  return { title: translate("metaTitle") };
}

type GradingEventPageProps = {
  params: Promise<{ disciplineId: string; eventId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function GradingEventPage({
  params,
  searchParams,
}: GradingEventPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts.gradings");
  const translateEvent = await getTranslations("Belts.gradings.event");
  const translateBelts = await getTranslations("Belts");
  const formatter = await getFormatter();
  const { disciplineId, eventId } = await params;
  const query = await searchParams;
  const event = await getGradingEvent(eventId);
  if (!event) {
    notFound();
  }
  const isOpen = event.status === "OPEN";
  const formattedDate = formatter.dateTime(event.date, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="flex flex-col gap-6">
      {query.created ? (
        <FlashToast variant="success" message={translate("created")} />
      ) : null}
      <Breadcrumbs
        segments={[
          { label: translateBelts("title"), href: "/belts" },
          { label: event.discipline.name, href: `/belts/${disciplineId}` },
          {
            label: translate("metaTitle"),
            href: `/belts/${disciplineId}/gradings`,
          },
          { label: event.name },
        ]}
      />
      <PageHeader
        icon={Award}
        title={event.name}
        meta={
          <>
            <Badge variant="outline">{event.discipline.name}</Badge>
            <span className="text-muted-foreground text-sm tabular-nums">
              {formattedDate}
            </span>
            {event.location ? (
              <span className="text-muted-foreground text-sm">
                {event.location.name}
              </span>
            ) : null}
            <Badge
              variant="secondary"
              className={
                isOpen
                  ? "bg-info/10 text-info-text text-xs"
                  : "bg-muted text-muted-foreground text-xs"
              }
            >
              {translate(`status.${event.status}`)}
            </Badge>
          </>
        }
        actions={
          canEdit && isOpen ? (
            <>
              <form action={sendGradingInvitesAction}>
                <input type="hidden" name="eventId" value={event.id} />
                <Button type="submit" variant="outline">
                  <Send aria-hidden="true" className="size-4" />
                  {translateEvent("emailInvites")}
                </Button>
              </form>
              <form action={closeGradingEventAction}>
                <input type="hidden" name="eventId" value={event.id} />
                <Button type="submit" variant="outline">
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                  {translateEvent("close")}
                </Button>
              </form>
            </>
          ) : undefined
        }
      />

      <SectionCard
        title={translateEvent("studentsTitle")}
        description={translateEvent("studentsDescription")}
      >
        {event.students.length === 0 ? (
          <EmptyState
            icon="belts"
            compact
            title={translateEvent("empty")}
            description=""
          />
        ) : (
          <div className="divide-border flex flex-col divide-y rounded-lg border">
            {event.students.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="font-medium" dir="auto">
                    {row.student.firstName} {row.student.lastName}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {translateEvent("target", {
                      belt: row.targetBeltRangeEntry?.name ?? "—",
                    })}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="secondary"
                    className={
                      row.outcome === "PROMOTED"
                        ? "bg-success/10 text-success-text text-xs"
                        : row.outcome === "ABSENT"
                          ? "bg-warning/10 text-warning-text text-xs"
                          : "bg-info/10 text-info-text text-xs"
                    }
                  >
                    {translateEvent(`outcomes.${row.outcome}`)}
                  </Badge>
                  {canEdit && isOpen ? (
                    <>
                      {row.outcome !== "PROMOTED" ? (
                        <form action={recordGradingOutcomeAction}>
                          <input
                            type="hidden"
                            name="eventId"
                            value={event.id}
                          />
                          <input
                            type="hidden"
                            name="studentId"
                            value={row.student.id}
                          />
                          <input
                            type="hidden"
                            name="outcome"
                            value="PROMOTED"
                          />
                          <Button type="submit" size="sm">
                            <Award aria-hidden="true" className="size-4" />
                            {translateEvent("promote")}
                          </Button>
                        </form>
                      ) : null}
                      {row.outcome !== "ABSENT" ? (
                        <form action={recordGradingOutcomeAction}>
                          <input
                            type="hidden"
                            name="eventId"
                            value={event.id}
                          />
                          <input
                            type="hidden"
                            name="studentId"
                            value={row.student.id}
                          />
                          <input type="hidden" name="outcome" value="ABSENT" />
                          <Button type="submit" size="sm" variant="ghost">
                            <X aria-hidden="true" className="size-4" />
                            {translateEvent("absent")}
                          </Button>
                        </form>
                      ) : (
                        <form action={recordGradingOutcomeAction}>
                          <input
                            type="hidden"
                            name="eventId"
                            value={event.id}
                          />
                          <input
                            type="hidden"
                            name="studentId"
                            value={row.student.id}
                          />
                          <input type="hidden" name="outcome" value="PENDING" />
                          <Button type="submit" size="sm" variant="ghost">
                            <RotateCcw aria-hidden="true" className="size-4" />
                            {translateEvent("reset")}
                          </Button>
                        </form>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
