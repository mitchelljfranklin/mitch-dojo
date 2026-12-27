import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: true,
  locationId: "loc-1" as string | null,
  checkInResult: {
    outcome: "ok",
    markedAt: "2026-06-15T18:05:00.000Z",
    source: "CHECKIN",
    canUndo: true,
  } as Awaited<ReturnType<typeof import("@/lib/db/checkin").checkInStudent>>,
  undoResult: "ok" as "ok" | "not_found" | "not_allowed",
  checkInStudent: vi.fn(),
  undoCheckinStudent: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn((url: string) => {
    const error = new Error("NEXT_REDIRECT") as Error & { digest: string };
    error.digest = url;
    throw error;
  }),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: () => mocks.allowed,
}));
vi.mock("@/lib/db/checkin", () => ({
  getLocationIdByCheckinToken: async () => mocks.locationId,
  checkInStudent: mocks.checkInStudent,
  undoCheckinStudent: mocks.undoCheckinStudent,
}));

const { checkInAction, undoCheckinAction } = await import("./actions");

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  mocks.allowed = true;
  mocks.locationId = "loc-1";
  mocks.checkInStudent.mockReset();
  mocks.undoCheckinStudent.mockReset();
  mocks.revalidatePath.mockReset();
  mocks.redirect.mockClear();
});

describe("checkInAction", () => {
  const base = { token: "tok", sessionId: "sess-1", studentId: "stu-1" };

  it("returns the real row state from the database", async () => {
    mocks.checkInStudent.mockResolvedValue(mocks.checkInResult);
    const result = await checkInAction(form(base));
    expect(result).toEqual({
      outcome: "ok",
      checkedInAt: "2026-06-15T18:05:00.000Z",
      source: "CHECKIN",
      canUndo: true,
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/checkin/tok");
  });

  it("maps manual, missing and rate-limited outcomes", async () => {
    mocks.checkInStudent.mockResolvedValue({ outcome: "manual" });
    expect(await checkInAction(form(base))).toEqual({ outcome: "manual" });

    mocks.checkInStudent.mockResolvedValue({ outcome: "not_found" });
    expect(await checkInAction(form(base))).toEqual({ outcome: "not_found" });

    mocks.allowed = false;
    expect(await checkInAction(form(base))).toEqual({ outcome: "rate" });
  });

  it("returns not_found for an unknown token", async () => {
    mocks.locationId = null;
    expect(await checkInAction(form(base))).toEqual({ outcome: "not_found" });
    expect(mocks.checkInStudent).not.toHaveBeenCalled();
  });

  it("redirects with the gate error for suspended or agreement-blocked students", async () => {
    mocks.checkInStudent.mockResolvedValue({ outcome: "suspended" });
    await expect(
      checkInAction(form({ ...base, kiosk: "1" })),
    ).rejects.toMatchObject({
      digest: "/checkin/tok?error=suspended&kiosk=1",
    });

    mocks.checkInStudent.mockResolvedValue({ outcome: "agreements" });
    await expect(checkInAction(form(base))).rejects.toMatchObject({
      digest: "/checkin/tok?error=agreements",
    });
  });
});

describe("undoCheckinAction", () => {
  const base = { token: "tok", sessionId: "sess-1", studentId: "stu-1" };

  it("returns undone and revalidates on success", async () => {
    mocks.undoCheckinStudent.mockResolvedValue("ok");
    expect(await undoCheckinAction(form(base))).toEqual({ outcome: "undone" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/checkin/tok");
  });

  it("maps guarded failure outcomes", async () => {
    mocks.undoCheckinStudent.mockResolvedValue("not_allowed");
    expect(await undoCheckinAction(form(base))).toEqual({
      outcome: "not_allowed",
    });
    mocks.undoCheckinStudent.mockResolvedValue("not_found");
    expect(await undoCheckinAction(form(base))).toEqual({
      outcome: "not_found",
    });
    mocks.allowed = false;
    expect(await undoCheckinAction(form(base))).toEqual({ outcome: "rate" });
  });
});
