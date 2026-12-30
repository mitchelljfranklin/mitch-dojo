import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getCurrentUser: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createCourse: vi.fn(),
  updateCourse: vi.fn(),
  deleteCourse: vi.fn(),
  setSessionStatus: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/db/courses", () => ({
  createCourse: mocks.createCourse,
  updateCourse: mocks.updateCourse,
  deleteCourse: mocks.deleteCourse,
}));
vi.mock("@/lib/db/sessions", () => ({
  setSessionStatus: mocks.setSessionStatus,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_COURSE: "CREATE_COURSE",
    UPDATE_COURSE: "UPDATE_COURSE",
    DELETE_COURSE: "DELETE_COURSE",
    UPDATE_SESSION_STATUS: "UPDATE_SESSION_STATUS",
  },
}));

const { createCourseAction, setSessionStatusAction, updateCourseAction } =
  await import("./courses");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  data.set("name", "Kids Karate");
  data.set("description", "");
  data.set("locationId", "loc-1");
  data.set("disciplineId", "disc-1");
  data.set("trainerId", "");
  data.set("isActive", "on");
  data.set("slotWeekday", "1");
  data.set("slotStartTime", "18:00");
  data.set("slotEndTime", "19:00");
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getCurrentUser.mockResolvedValue({ id: "staff-1" });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("stale course and session ids", () => {
  it("returns a safe error when a course references a deleted location or discipline", async () => {
    mocks.createCourse.mockRejectedValueOnce(
      new Error("Foreign key constraint failed on the field: locationId"),
    );
    expect(await createCourseAction(undefined, form({}))).toEqual({
      error: "invalid",
    });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("returns notFound for a stale course update and no-ops a stale session toggle", async () => {
    mocks.updateCourse.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updateCourseAction(undefined, form({ courseId: "gone" })),
    ).toEqual({ error: "notFound" });
    expect(mocks.logAudit).not.toHaveBeenCalled();

    mocks.setSessionStatus.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    await setSessionStatusAction(
      form({ sessionId: "gone", courseId: "c1", status: "CANCELLED" }),
    );
    expect(mocks.logAudit).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
