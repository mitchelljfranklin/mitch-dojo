import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  createVerificationType: vi.fn(),
  deleteTrainerVerification: vi.fn(),
  deleteVerificationType: vi.fn(),
  getVerificationType: vi.fn(),
  saveTrainerVerification: vi.fn(),
  setVerificationTypeActive: vi.fn(),
  updateVerificationType: vi.fn(),
  logAudit: vi.fn(),
  storageDelete: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/db/verifications", () => ({
  createVerificationType: mocks.createVerificationType,
  deleteTrainerVerification: mocks.deleteTrainerVerification,
  deleteVerificationType: mocks.deleteVerificationType,
  getVerificationType: mocks.getVerificationType,
  saveTrainerVerification: mocks.saveTrainerVerification,
  setVerificationTypeActive: mocks.setVerificationTypeActive,
  updateVerificationType: mocks.updateVerificationType,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_VERIFICATION_TYPE: "CREATE_VERIFICATION_TYPE",
    UPDATE_VERIFICATION_TYPE: "UPDATE_VERIFICATION_TYPE",
    DELETE_VERIFICATION_TYPE: "DELETE_VERIFICATION_TYPE",
    RECORD_VERIFICATION: "RECORD_VERIFICATION",
    DELETE_VERIFICATION: "DELETE_VERIFICATION",
  },
}));
vi.mock("@/lib/storage", () => ({
  storage: { delete: mocks.storageDelete },
}));
vi.mock("@/lib/upload-validation", () => ({
  getUploadLimits: vi.fn(),
  isAllowedUploadExtension: vi.fn(),
  isDangerousUploadMime: vi.fn(),
  validateMagicBytes: vi.fn(),
}));

const {
  deleteTrainerVerificationAction,
  deleteVerificationTypeAction,
  saveTrainerVerificationAction,
  toggleVerificationTypeAction,
  updateVerificationTypeAction,
} = await import("./verifications");

function verificationForm(
  verificationId: string,
  fields: Record<string, string> = {},
): FormData {
  const form = new FormData();
  form.append("verificationId", verificationId);
  form.append("typeId", verificationId);
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.storageDelete.mockResolvedValue(undefined);
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("deleteTrainerVerificationAction", () => {
  it("logs the trainer name snapshot when the trainer is gone", async () => {
    mocks.deleteTrainerVerification.mockResolvedValue({
      documentKey: null,
      trainerId: null,
      trainerName: "Former Sensei",
    });

    const result = await deleteTrainerVerificationAction(
      undefined,
      verificationForm("verify-1"),
    );

    expect(result).toEqual({ ok: true, message: "removed" });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "DELETE_VERIFICATION",
      "Trainer",
      undefined,
      {
        verificationId: "verify-1",
        trainerName: "Former Sensei",
        operational: "trainerVerification",
      },
    );
  });

  it("links existing trainers and deletes the stored document", async () => {
    mocks.deleteTrainerVerification.mockResolvedValue({
      documentKey: "trainer-verification-1.pdf",
      trainerId: "trainer-1",
      trainerName: "Marcus Silva",
    });

    await deleteTrainerVerificationAction(
      undefined,
      verificationForm("verify-2"),
    );

    expect(mocks.storageDelete).toHaveBeenCalledWith(
      "trainer-verification-1.pdf",
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "DELETE_VERIFICATION",
      "Trainer",
      "trainer-1",
      {
        verificationId: "verify-2",
        trainerName: "Marcus Silva",
      },
    );
  });
});

describe("verification type audit snapshots", () => {
  it("records the deleted type name so historic rows stay readable", async () => {
    mocks.getVerificationType.mockResolvedValue({
      id: "verify-type-1",
      name: "First aid",
    });
    mocks.deleteVerificationType.mockResolvedValue(undefined);

    await deleteVerificationTypeAction(verificationForm("verify-type-1"));

    expect(mocks.deleteVerificationType).toHaveBeenCalledWith("verify-type-1");
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "DELETE_VERIFICATION_TYPE",
      "VerificationType",
      "verify-type-1",
      { name: "First aid" },
    );
  });

  it("does not leak raw deletion errors into the redirect URL", async () => {
    mocks.getVerificationType.mockResolvedValue({
      id: "verify-type-1",
      name: "First aid",
    });
    mocks.deleteVerificationType.mockRejectedValueOnce(
      new Error("FATAL: secret SQL detail"),
    );

    await deleteVerificationTypeAction(verificationForm("verify-type-1"));

    const url = String(mocks.redirect.mock.calls.at(-1)?.[0] ?? "");
    expect(decodeURIComponent(url)).toContain("deleteFailed");
    expect(decodeURIComponent(url)).not.toContain("secret SQL detail");
  });

  it("records the type name alongside the active toggle", async () => {
    mocks.getVerificationType.mockResolvedValue({
      id: "verify-type-1",
      name: "First aid",
    });
    mocks.setVerificationTypeActive.mockResolvedValue(undefined);

    await toggleVerificationTypeAction(
      verificationForm("verify-type-1", { isActive: "true" }),
    );

    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_VERIFICATION_TYPE",
      "VerificationType",
      "verify-type-1",
      { isActive: true, name: "First aid" },
    );
  });
});

describe("saveTrainerVerificationAction stale record races", () => {
  it("returns invalid when the existing row disappears or a concurrent create wins", async () => {
    const recordForm = new FormData();
    recordForm.set("trainerId", "t1");
    recordForm.set("typeId", "v1");
    recordForm.set("referenceNumber", "BC-123");
    recordForm.set("issuedAt", "2024-01-01");
    recordForm.set("expiresAt", "2027-01-01");
    recordForm.set("notes", "");

    mocks.saveTrainerVerification.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    expect(await saveTrainerVerificationAction(undefined, recordForm)).toEqual({
      error: "invalid",
    });

    const uniqueError = Object.assign(new Error("Unique constraint failed"), {
      code: "P2002",
    });
    mocks.saveTrainerVerification.mockRejectedValueOnce(uniqueError);
    expect(await saveTrainerVerificationAction(undefined, recordForm)).toEqual({
      error: "invalid",
    });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});

describe("verification stale id handling", () => {
  it("returns invalid for a stale verification type update", async () => {
    mocks.updateVerificationType.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    const result = await updateVerificationTypeAction(
      undefined,
      verificationForm("gone", { name: "First aid", sortOrder: "" }),
    );
    expect(result).toEqual({ error: "invalid" });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });

  it("ignores a stale type on toggle and returns invalid when the record is gone", async () => {
    mocks.getVerificationType.mockResolvedValueOnce(null);
    await toggleVerificationTypeAction(
      verificationForm("gone", { isActive: "true" }),
    );
    expect(mocks.setVerificationTypeActive).not.toHaveBeenCalled();

    mocks.deleteTrainerVerification.mockRejectedValueOnce(
      new Error("Record to delete not found."),
    );
    expect(
      await deleteTrainerVerificationAction(
        undefined,
        verificationForm("gone"),
      ),
    ).toEqual({ error: "invalid" });
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
