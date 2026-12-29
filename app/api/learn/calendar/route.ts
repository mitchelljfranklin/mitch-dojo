import { getPublishedLearningPageByKind } from "@/lib/db/learning";
import { getLearnerUpcomingSessions } from "@/lib/db/schedule";
import { listAccessibleStudents } from "@/lib/db/learners";
import { buildIcs, combineDateAndTime, type IcsEvent } from "@/lib/ics";
import { getLearnerSession } from "@/lib/learner-auth";
import { isLearningEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

// Learner-session .ics of the selected child's upcoming classes. The child is
// passed explicitly (?child=) because the learner layout's selection cookie is
// scoped to /learn and is not sent to /api. The schedule page must be published
// and visible to that child, so a locked or hidden schedule cannot be exported.
export async function GET(request: Request) {
  if (!(await isLearningEnabled())) {
    return new Response("Not found", { status: 404 });
  }
  const session = await getLearnerSession();
  if (!session) return new Response("Not found", { status: 404 });

  const students = await listAccessibleStudents(session.accountId);
  const requested = new URL(request.url).searchParams.get("child");
  if (requested && !students.some((student) => student.id === requested)) {
    return new Response("Not found", { status: 404 });
  }
  const active =
    students.find((student) => student.id === requested) ?? students[0];
  if (!active) return new Response("Not found", { status: 404 });

  const page = await getPublishedLearningPageByKind(active.id, "SCHEDULE");
  if (!page || page.access.state !== "VISIBLE") {
    return new Response("Not found", { status: 404 });
  }

  const sessions = await getLearnerUpcomingSessions(active.id, {
    includeCancelled: true,
  });
  const events: IcsEvent[] = sessions.map((session) => {
    const cancelled = session.status === "CANCELLED";
    const descriptionParts = [
      session.trainerName ? `Trainer: ${session.trainerName}` : null,
      cancelled ? "This class has been cancelled." : null,
    ].filter((part): part is string => Boolean(part));
    return {
      uid: `${session.id}@mitch-dojo`,
      start: combineDateAndTime(session.date, session.startTime),
      end: combineDateAndTime(session.date, session.endTime),
      summary: cancelled
        ? `Cancelled: ${session.courseName}`
        : session.courseName,
      location: session.locationName,
      description:
        descriptionParts.length > 0 ? descriptionParts.join("\n") : null,
      status: session.status,
    };
  });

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
