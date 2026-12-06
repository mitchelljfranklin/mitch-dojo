import { getPublishedLearningPageByKind } from "@/lib/db/learning";
import { getLearnerUpcomingSessions } from "@/lib/db/schedule";
import { buildIcs, combineDateAndTime, type IcsEvent } from "@/lib/ics";
import { getLearningContext } from "@/lib/learning/context";

export const dynamic = "force-dynamic";

// Learner-session .ics of the active child's upcoming classes. The schedule
// page must be published and visible to that learner, so a locked or hidden
// schedule cannot be exported.
export async function GET() {
  const context = await getLearningContext();
  if (!context || !context.activeStudentId) {
    return new Response("Not found", { status: 404 });
  }

  const page = await getPublishedLearningPageByKind(
    context.activeStudentId,
    "SCHEDULE",
  );
  if (!page || page.access.state !== "VISIBLE") {
    return new Response("Not found", { status: 404 });
  }

  const sessions = await getLearnerUpcomingSessions(context.activeStudentId);
  const events: IcsEvent[] = sessions.map((session) => ({
    uid: `${session.id}@mitch-dojo`,
    start: combineDateAndTime(session.date, session.startTime),
    end: combineDateAndTime(session.date, session.endTime),
    summary: session.courseName,
    location: session.locationName,
    description: session.trainerName ? `Trainer: ${session.trainerName}` : null,
  }));

  const ics = buildIcs(
    events.sort((a, b) => a.start.getTime() - b.start.getTime()),
  );

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="classes.ics"',
      "Cache-Control": "no-store",
    },
  });
}
