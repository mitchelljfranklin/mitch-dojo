import { getClientIp } from "@/lib/client-ip";
import { listBookableSessions } from "@/lib/db/trials";
import { buildIcs, combineDateAndTime, type IcsEvent } from "@/lib/ics";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const CALENDAR_LOADS_PER_MIN = 60;

// Public add-to-calendar for a single bookable trial class. The session id is
// re-validated against the live public class list, so only class details that
// are already shown on /book can ever be exported — never personal data.
export async function GET(request: Request) {
  if (
    !rateLimit(
      "book-calendar",
      getClientIp(request.headers),
      CALENDAR_LOADS_PER_MIN,
    )
  ) {
    return new Response("Too many requests", { status: 429 });
  }

  const sessionId = new URL(request.url).searchParams.get("session") ?? "";
  if (!sessionId) return new Response("Not found", { status: 404 });

  const sessions = await listBookableSessions();
  const session = sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return new Response("Not found", { status: 404 });

  const sessionDate = new Date(`${session.date}T00:00:00.000Z`);
  const event: IcsEvent = {
    uid: `trial-${session.id}@mitch-dojo`,
    start: combineDateAndTime(sessionDate, session.startTime),
    end: combineDateAndTime(sessionDate, session.endTime),
    summary: `${session.courseName} (trial class)`,
    location: session.locationName,
    description: session.trainerName ? `Coach: ${session.trainerName}` : null,
  };

  return new Response(buildIcs([event]), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="trial-class.ics"',
      "Cache-Control": "no-store",
    },
  });
}
