import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: "import-test-user",
    permissions: [
      "students:create",
      "attendance:mark",
      "belts:edit",
      "memberships:edit",
    ],
  }),
  getCurrentUser: async () => ({ id: "import-test-user" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/db/audit", () => ({
  logAudit: vi.fn(async () => undefined),
  AUDIT_ACTIONS: {
    IMPORT_STUDENT: "IMPORT_STUDENT",
    IMPORT_ENROLLMENT: "IMPORT_ENROLLMENT",
  },
}));

const { commitStudentsImportAction, previewStudentsImportAction } =
  await import("@/lib/actions/students");
const { commitEnrollmentsImportAction, previewEnrollmentsImportAction } =
  await import("@/lib/actions/memberships");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let planId: string;

function csvFile(lines: string[]) {
  const data = new FormData();
  data.append(
    "file",
    new File([lines.join("\n")], "import.csv", { type: "text/csv" }),
  );
  return data;
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await prisma.location.create({
    data: {
      name: `Import Action Dojo ${suffix}`,
      isActive: true,
      sortOrder: 91,
    },
  });
  locationId = location.id;
  const plan = await prisma.membershipPlan.create({
    data: {
      name: `Import Action Plan ${suffix}`,
      planType: "RECURRING",
      billingPeriod: "MONTHLY",
      priceCents: 10000,
      isActive: true,
    },
  });
  planId = plan.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.student.deleteMany({
    where: { lastName: { contains: suffix } },
  });
  await prisma.membershipPlan
    .deleteMany({ where: { id: planId } })
    .catch(() => undefined);
  await prisma.location
    .deleteMany({ where: { id: locationId } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("CSV import actions", () => {
  it("previews without writing and treats a blank-email re-import as a duplicate by name + location", async () => {
    const rows = [
      "FirstName,LastName,Email,Status,Locations,PrimaryLocation",
      `Blank,EmailKid${suffix},,ACTIVE,Import Action Dojo ${suffix},Import Action Dojo ${suffix}`,
    ];
    const preview = await previewStudentsImportAction(undefined, csvFile(rows));
    expect(preview).toMatchObject({ ok: true });
    expect(
      await prisma.student.count({
        where: { lastName: `EmailKid${suffix}` },
      }),
    ).toBe(0);

    const firstCommit = await commitStudentsImportAction(
      undefined,
      csvFile(rows),
    );
    expect(firstCommit).toMatchObject({
      ok: true,
      summary: { created: 1, failed: 0 },
    });
    expect(
      await prisma.student.count({
        where: { lastName: `EmailKid${suffix}` },
      }),
    ).toBe(1);

    const secondPreview = await previewStudentsImportAction(
      undefined,
      csvFile(rows),
    );
    expect(secondPreview).toMatchObject({
      ok: true,
      preview: { valid: 0, duplicates: 1 },
    });
    const secondCommit = await commitStudentsImportAction(
      undefined,
      csvFile(rows),
    );
    expect(secondCommit?.ok).toBe(false);
    expect(
      await prisma.student.count({
        where: { lastName: `EmailKid${suffix}` },
      }),
    ).toBe(1);
  });

  it("returns row-numbered errors and structured summaries while importing valid rows", async () => {
    const lines = [
      "FirstName,LastName,Email,Status,Locations,PrimaryLocation",
      `Valid,ImportRow${suffix},valid-${suffix}@example.test,ACTIVE,Import Action Dojo ${suffix},Import Action Dojo ${suffix}`,
      `Broken,ImportRow${suffix},,ACTIVE,No Such Dojo ${suffix},No Such Dojo ${suffix}`,
    ];
    const preview = await previewStudentsImportAction(
      undefined,
      csvFile(lines),
    );
    expect(preview?.ok).toBe(true);
    if (preview?.ok && "preview" in preview) {
      expect(preview.preview.errors).toBe(1);
      expect(preview.preview.errorMessages[0]).toMatch(/^Row 3:/);
    }

    const commit = await commitStudentsImportAction(undefined, csvFile(lines));
    expect(commit).toMatchObject({
      ok: true,
      summary: { created: 1, failed: 1 },
    });
    if (commit?.ok && "summary" in commit) {
      expect(commit.summary.errors[0]).toMatch(/^Row 3:/);
    }
  });

  it("reports invalid student emails and rolled or ambiguous birth dates as row errors", async () => {
    const location = `Import Action Dojo ${suffix}`;
    const lines = [
      "FirstName,LastName,Email,DateOfBirth,Status,Locations,PrimaryLocation",
      `ValidDate,ImportStrict${suffix},MixedCase-${suffix}@Example.Test,2010-05-14,ACTIVE,${location},${location}`,
      `BadEmail,ImportStrict${suffix},not-an-email,,ACTIVE,${location},${location}`,
      `Rolled,ImportStrict${suffix},rolled-${suffix}@example.test,2010-02-30,ACTIVE,${location},${location}`,
      `Ambiguous,ImportStrict${suffix},ambiguous-${suffix}@example.test,14/05/2010,ACTIVE,${location},${location}`,
    ];
    const preview = await previewStudentsImportAction(
      undefined,
      csvFile(lines),
    );
    expect(preview).toMatchObject({
      ok: true,
      preview: { valid: 1, errors: 3, duplicates: 0 },
    });
    if (!preview?.ok || !("preview" in preview)) {
      throw new Error("expected a preview");
    }
    const rowMessage = (rowNumber: number) =>
      preview.preview.rows.find((row) => row.rowNumber === rowNumber)
        ?.messages[0] ?? "";
    expect(rowMessage(3)).toContain("valid email address");
    expect(rowMessage(4)).toContain("valid date of birth");
    expect(rowMessage(5)).toContain("valid date of birth");

    const commit = await commitStudentsImportAction(undefined, csvFile(lines));
    expect(commit).toMatchObject({
      ok: true,
      summary: { created: 1, failed: 3 },
    });
    const imported = await prisma.student.findMany({
      where: { lastName: `ImportStrict${suffix}` },
      select: { firstName: true, email: true, dateOfBirth: true },
    });
    expect(imported).toEqual([
      {
        firstName: "ValidDate",
        email: `mixedcase-${suffix}@example.test`,
        dateOfBirth: new Date("2010-05-14T00:00:00.000Z"),
      },
    ]);
  });

  it("counts only already-enrolled students separately from duplicate CSV rows in the enrollment summary", async () => {
    const email = `enroll-summary-${suffix}@example.test`;
    await prisma.student.create({
      data: {
        firstName: "Enroll",
        lastName: `Summary${suffix}`,
        email,
        status: "ACTIVE",
      },
    });
    const lines = [
      "Email,FirstName,LastName,Plan,StartDate",
      `${email},,,Import Action Plan ${suffix},`,
      `${email},,,Import Action Plan ${suffix},`,
    ];
    const commit = await commitEnrollmentsImportAction(
      undefined,
      csvFile(lines),
    );
    expect(commit?.ok).toBe(true);
    if (commit?.ok) {
      expect(commit.message).toContain(
        "Imported enrollments: 1 (0 already enrolled).",
      );
    }
  });

  it("reports an invalid non-blank enrollment start date as a row error in preview and commit", async () => {
    await prisma.student.create({
      data: {
        firstName: "Enroll",
        lastName: `ImportDate${suffix}`,
        email: `enroll-date-${suffix}@example.test`,
        status: "ACTIVE",
      },
    });
    const lines = [
      "Email,FirstName,LastName,Plan,StartDate",
      `enroll-date-${suffix}@example.test,Enroll,ImportDate${suffix},Import Action Plan ${suffix},2026-02-31`,
    ];
    const preview = await previewEnrollmentsImportAction(
      undefined,
      csvFile(lines),
    );
    expect(preview?.ok).toBe(true);
    if (preview?.ok && "preview" in preview) {
      expect(preview.preview.errors).toBe(1);
      expect(preview.preview.errorMessages[0]).toMatch(/^Row 2:/);
      expect(preview.preview.errorMessages[0]).toContain("valid start date");
    }
    const commit = await commitEnrollmentsImportAction(
      undefined,
      csvFile(lines),
    );
    expect(commit?.ok).toBe(false);
    if (commit && !commit.ok) {
      expect(commit.error).toContain("Row 2:");
    }
    expect(
      await prisma.enrollment.count({
        where: { student: { lastName: `ImportDate${suffix}` } },
      }),
    ).toBe(0);

    const blankDateLines = [
      "Email,FirstName,LastName,Plan,StartDate",
      `enroll-date-${suffix}@example.test,Enroll,ImportDate${suffix},Import Action Plan ${suffix},`,
    ];
    const blankPreview = await previewEnrollmentsImportAction(
      undefined,
      csvFile(blankDateLines),
    );
    expect(blankPreview).toMatchObject({
      ok: true,
      preview: { valid: 1, errors: 0 },
    });
  });
});
