import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getCurrentUser: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createTrainer: vi.fn(),
  updateTrainer: vi.fn(),
  deleteTrainer: vi.fn(),
  logAudit: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/db/trainers", () => ({
  createTrainer: mocks.createTrainer,
  updateTrainer: mocks.updateTrainer,
  deleteTrainer: mocks.deleteTrainer,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_TRAINER: "CREATE_TRAINER",
    UPDATE_TRAINER: "UPDATE_TRAINER",
    DELETE_TRAINER: "DELETE_TRAINER",
  },
}));

const { createTrainerAction, deleteTrainerAction, updateTrainerAction } =
  await import("./trainers");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  data.set("name", "Sensei Kenji");
  data.set("email", "");
  data.set("phone", "");
  data.set("bio", "");
  data.set("isActive", "on");
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getCurrentUser.mockResolvedValue({ id: "staff-1" });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("stale trainer and linked-account ids", () => {
  it("returns invalid for a stale linked account and stale update", async () => {
    mocks.createTrainer.mockRejectedValueOnce(
      new Error("Foreign key constraint failed on the field: userId"),
    );
    expect(
      await createTrainerAction(undefined, form({ userId: "missing-user" })),
    ).toEqual({ error: "invalid" });
    expect(mocks.logAudit).not.toHaveBeenCalled();

    mocks.updateTrainer.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(
      await updateTrainerAction(undefined, form({ trainerId: "gone" })),
    ).toEqual({ error: "invalid" });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("ignores deleting a trainer that is already gone", async () => {
    mocks.deleteTrainer.mockRejectedValueOnce(
      new Error("Record to delete not found."),
    );
    await deleteTrainerAction(form({ trainerId: "gone" }));
    expect(mocks.logAudit).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
