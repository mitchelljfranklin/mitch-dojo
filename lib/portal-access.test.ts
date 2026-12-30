import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  getLearnerSession: vi.fn(),
  listAccessibleStudents: vi.fn(),
  resolvePortalToken: vi.fn(),
  getHouseholdPortalChildren: vi.fn(),
  findStudent: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/learner-auth", () => ({
  getLearnerSession: mocks.getLearnerSession,
}));
vi.mock("@/lib/db/learners", () => ({
  listAccessibleStudents: mocks.listAccessibleStudents,
}));
vi.mock("@/lib/db/portal", () => ({
  resolvePortalToken: mocks.resolvePortalToken,
  getHouseholdPortalChildren: mocks.getHouseholdPortalChildren,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { student: { findUnique: mocks.findStudent } },
}));

const { getPortalAccess } = await import("./portal-access");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookies.mockResolvedValue({
    get: () => ({ value: "legacy-portal-token" }),
  });
});

describe("getPortalAccess", () => {
  it("does not fall through to a legacy portal cookie when a learner session has no linked students", async () => {
    mocks.getLearnerSession.mockResolvedValue({
      accountId: "account-1",
      email: "a@example.test",
      name: "Account",
    });
    mocks.listAccessibleStudents.mockResolvedValue([]);
    mocks.resolvePortalToken.mockResolvedValue({ studentId: "student-other" });

    await expect(getPortalAccess()).resolves.toBeNull();
    expect(mocks.resolvePortalToken).not.toHaveBeenCalled();
  });

  it("returns learner access when the session has linked students", async () => {
    mocks.getLearnerSession.mockResolvedValue({
      accountId: "account-1",
      email: "a@example.test",
      name: "Account",
    });
    const students = [{ id: "student-1", firstName: "A", lastName: "B" }];
    mocks.listAccessibleStudents.mockResolvedValue(students);

    await expect(getPortalAccess()).resolves.toEqual({
      source: "learner",
      accountId: "account-1",
      students,
      householdId: null,
    });
    expect(mocks.resolvePortalToken).not.toHaveBeenCalled();
  });

  it("uses a legacy portal cookie only without a learner session", async () => {
    mocks.getLearnerSession.mockResolvedValue(null);
    mocks.resolvePortalToken.mockResolvedValue({ studentId: "student-1" });
    mocks.findStudent.mockResolvedValue({
      id: "student-1",
      firstName: "Legacy",
      lastName: "Member",
    });

    await expect(getPortalAccess()).resolves.toEqual({
      source: "token",
      accountId: null,
      students: [{ id: "student-1", firstName: "Legacy", lastName: "Member" }],
      householdId: null,
    });
    expect(mocks.resolvePortalToken).toHaveBeenCalledWith(
      "legacy-portal-token",
    );
  });
});
