import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getLearnerSession: vi.fn(),
  resolvePortalToken: vi.fn(),
  rateLimit: vi.fn(() => true),
  getClientIp: vi.fn(() => "127.0.0.1"),
}));

vi.mock("@/lib/env", () => ({
  env: { APP_URL: "https://dojo.example.test" },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: mocks.getClientIp }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/db/portal", () => ({
  resolvePortalToken: mocks.resolvePortalToken,
}));
vi.mock("@/lib/learner-auth", () => ({
  getLearnerSession: mocks.getLearnerSession,
}));

const { GET } = await import("./route");

function request(): NextRequest {
  return new NextRequest("http://localhost/portal/welcome?token=raw-token");
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rateLimit.mockReturnValue(true);
  mocks.getClientIp.mockReturnValue("127.0.0.1");
});

describe("portal welcome token exchange", () => {
  it("discards the legacy cookie exchange when a learner session is active", async () => {
    mocks.getLearnerSession.mockResolvedValue({
      accountId: "account-1",
      email: "member@example.test",
      name: "Member",
    });
    mocks.resolvePortalToken.mockResolvedValue({ studentId: "student-1" });

    const response = await GET(request());

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/portal");
    expect(response.cookies.get("portal_token")?.value).toBe("");
    expect(mocks.resolvePortalToken).not.toHaveBeenCalled();
  });

  it("sets the legacy cookie when no learner session exists", async () => {
    mocks.getLearnerSession.mockResolvedValue(null);
    mocks.resolvePortalToken.mockResolvedValue({ studentId: "student-1" });

    const response = await GET(request());

    expect(response.status).toBe(307);
    expect(response.cookies.get("portal_token")?.value).toBe("raw-token");
    expect(response.cookies.get("portal_token")?.secure).toBe(true);
  });
});
