import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getTranslations: vi.fn(async () => (key: string) => key),
  findStudentForImport: vi.fn(),
  courseFindMany: vi.fn(),
  attendanceFindMany: vi.fn(),
  setSessionAttendance: vi.fn(),
  recordBackfillAttendance: vi.fn(),
  logAudit: vi.fn(),
  redirect: vi.fn(),
  tx: {},
  transaction: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
  getCurrentUser: vi.fn(async () => ({ id: "staff-1" })),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/db/attendance", () => ({
  setSessionAttendance: mocks.setSessionAttendance,
  recordBackfillAttendance: mocks.recordBackfillAttendance,
}));
vi.mock("@/lib/db/students", () => ({
  findStudentForImport: mocks.findStudentForImport,
}));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: { IMPORT_ATTENDANCE: "IMPORT_ATTENDANCE" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    course: { findMany: mocks.courseFindMany },
    attendance: { findMany: mocks.attendanceFindMany },
    classSession: { findUnique: vi.fn() },
    $transaction: mocks.transaction,
  },
}));

const { previewAttendanceImportAction, commitAttendanceImportAction } =
  await import("./attendance");

function csvForm(csv: string): FormData {
  const form = new FormData();
  form.set("file", new File([csv], "attendance.csv", { type: "text/csv" }));
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(
    async (callback: (tx: unknown) => Promise<unknown>) => callback(mocks.tx),
  );
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.courseFindMany.mockResolvedValue([
    { id: "course-1", name: "Karate Kids", locationId: "loc-1" },
  ]);
  mocks.findStudentForImport.mockResolvedValue({
    status: "found",
    studentId: "student-1",
  });
  mocks.attendanceFindMany.mockResolvedValue([]);
  mocks.recordBackfillAttendance.mockResolvedValue({
    outcome: "created",
    sessionId: "session-1",
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("attendance CSV import preview", () => {
  it("uses UTC-midnight calendar dates in preview and duplicate queries", async () => {
    const original = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      const result = await previewAttendanceImportAction(
        undefined,
        csvForm(
          "date,course,email,status\n2026-12-27,Karate Kids,a@b.c,PRESENT\n",
        ),
      );
      expect(result?.ok).toBe(true);
      if (!result?.ok) throw new Error("expected preview to succeed");
      expect(mocks.attendanceFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            session: expect.objectContaining({
              date: { in: [new Date("2026-12-27T00:00:00.000Z")] },
            }),
          }),
        }),
      );
      await commitAttendanceImportAction(
        undefined,
        csvForm(
          "date,course,email,status\n2026-12-27,Karate Kids,a@b.c,PRESENT\n",
        ),
      );
      expect(mocks.recordBackfillAttendance).toHaveBeenCalledWith(
        expect.objectContaining({
          date: new Date("2026-12-27T00:00:00.000Z"),
        }),
        mocks.tx,
      );
      expect(mocks.logAudit).toHaveBeenCalledWith(
        "staff-1",
        "IMPORT_ATTENDANCE",
        "Course",
        undefined,
        {
          imported: 1,
          skipped: 0,
          failed: 0,
          operational: "attendanceImport",
        },
      );
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it("flags a future calendar date and matches an existing UTC session as duplicate", async () => {
    mocks.attendanceFindMany.mockResolvedValue([
      {
        studentId: "student-1",
        session: {
          courseId: "course-1",
          date: new Date("2026-12-27T00:00:00.000Z"),
        },
      },
    ]);
    const duplicate = await previewAttendanceImportAction(
      undefined,
      csvForm(
        "date,course,email,status\n2026-12-27,Karate Kids,a@b.c,PRESENT\n",
      ),
    );
    expect(duplicate?.ok).toBe(true);
    if (duplicate?.ok) {
      expect(duplicate.preview.duplicates).toBe(1);
    }

    const future = await previewAttendanceImportAction(
      undefined,
      csvForm(
        "date,course,email,status\n2099-01-01,Karate Kids,a@b.c,PRESENT\n",
      ),
    );
    expect(future?.ok).toBe(true);
    if (future?.ok) {
      expect(future.preview.errors).toBe(1);
    }
  });

  it("reports duplicate course names as ambiguous instead of using the last one", async () => {
    mocks.courseFindMany.mockResolvedValue([
      { id: "course-1", name: "Karate Kids", locationId: "loc-1" },
      { id: "course-2", name: "karate kids ", locationId: "loc-2" },
    ]);

    const preview = await previewAttendanceImportAction(
      undefined,
      csvForm(
        "date,course,email,status\n2026-12-27,Karate Kids,a@b.c,PRESENT\n",
      ),
    );
    expect(preview?.ok).toBe(true);
    if (!preview?.ok) throw new Error("expected preview to succeed");
    expect(preview.preview.valid).toBe(0);
    expect(preview.preview.errors).toBe(1);
    expect(preview.preview.errorMessages).toEqual(["ambiguousCourse"]);

    const commit = await commitAttendanceImportAction(
      undefined,
      csvForm(
        "date,course,email,status\n2026-12-27,Karate Kids,a@b.c,PRESENT\n",
      ),
    );
    expect(commit).toMatchObject({ ok: false });
    expect(mocks.recordBackfillAttendance).not.toHaveBeenCalled();
  });

  it("runs every imported row in one transaction and returns an error on failure", async () => {
    mocks.recordBackfillAttendance
      .mockResolvedValueOnce({ outcome: "created", sessionId: "session-1" })
      .mockRejectedValueOnce(new Error("database failure"));

    const commit = await commitAttendanceImportAction(
      undefined,
      csvForm(
        "date,course,email,status\n2026-12-26,Karate Kids,a@b.c,PRESENT\n2026-12-27,Karate Kids,a@b.c,PRESENT\n",
      ),
    );

    expect(commit).toMatchObject({ ok: false, error: "none" });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.recordBackfillAttendance).toHaveBeenCalledTimes(2);
    for (const call of mocks.recordBackfillAttendance.mock.calls) {
      expect(call[1]).toBe(mocks.tx);
    }
    expect(mocks.logAudit).not.toHaveBeenCalled();
  });
});
