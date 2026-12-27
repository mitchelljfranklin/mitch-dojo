import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: true,
  sessions: [
    {
      id: "session-alpha",
      courseName: "Karate Beginners",
      date: "2026-06-15",
      startTime: "18:00",
      endTime: "19:00",
      locationId: "loc-1",
      locationName: "Main Dojo",
      disciplineId: "disc-1",
      disciplineName: "Karate",
      trainerName: "Sensei Ada",
      full: false,
      remainingSpots: 3,
    },
  ],
}));

vi.mock("@/lib/rate-limit", () => ({
  rateLimit: () => mocks.allowed,
}));
vi.mock("@/lib/db/trials", () => ({
  listBookableSessions: async () => mocks.sessions,
}));

const { GET } = await import("./route");

beforeEach(() => {
  mocks.allowed = true;
});

describe("GET /api/book/calendar", () => {
  it("returns a calendar event for a bookable session", async () => {
    const response = await GET(
      new Request(
        "http://localhost:3000/api/book/calendar?session=session-alpha",
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/calendar");
    const body = await response.text();
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("SUMMARY:Karate Beginners (trial class)");
    expect(body).toContain("LOCATION:Main Dojo");
    expect(body).toContain("Coach: Sensei Ada");
  });

  it("returns 404 for a missing or non-bookable session id", async () => {
    const missing = await GET(
      new Request("http://localhost:3000/api/book/calendar"),
    );
    expect(missing.status).toBe(404);

    const unknown = await GET(
      new Request("http://localhost:3000/api/book/calendar?session=not-public"),
    );
    expect(unknown.status).toBe(404);
  });

  it("returns 429 when rate-limited", async () => {
    mocks.allowed = false;
    const response = await GET(
      new Request(
        "http://localhost:3000/api/book/calendar?session=session-alpha",
      ),
    );
    expect(response.status).toBe(429);
  });
});
