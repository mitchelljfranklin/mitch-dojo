import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";
import { AUDIT_ACTIONS } from "@/lib/db/audit";

// Server actions import next/navigation (redirect) and next/cache, and gate
// on the auth helpers. Mock those so an action can be exercised directly
// against the test database — this is the action layer the review flagged as
// untested (the medical-PHI gate lives here, not in the schema).
const mocks = vi.hoisted(() => ({
  actorId: "action-test-user",
  permissions: [] as string[],
  redirect: vi.fn((url: string) => {
    const error = new Error("NEXT_REDIRECT") as Error & { digest: string };
    error.digest = url;
    throw error;
  }),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.actorId,
    permissions: mocks.permissions,
  }),
  getCurrentUser: async () => ({ id: mocks.actorId }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

const {
  bulkAssignDisciplinesAction,
  bulkEnrollAction,
  bulkSetStatusAction,
  createStudentAction,
  addAttachmentAction,
  deleteStudentAction,
  deleteAttachmentAction,
  updateStudentAction,
  updateStudentStatusAction,
} = await import("@/lib/actions/students");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let actorId = "";
let actorRoleId = "";

function baseFields(): Record<string, string> {
  return {
    firstName: "Action",
    lastName: `Kid${suffix}`,
    email: "",
    phone: "",
    dateOfBirth: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    guardianName: "",
    guardianEmail: "",
    guardianPhone: "",
    guardianRelationship: "",
    medicalMedications: "",
    medicalConditions: "",
    medicalInjuries: "",
    addressLine: "",
    city: "",
    state: "",
    postcode: "",
    country: "",
    status: "ACTIVE",
    notes: "",
    primaryLocationId: locationId,
  };
}

function toFormData(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  form.append("locationIds", locationId);
  form.append("disciplineIds", disciplineId);
  return form;
}

async function runAction(
  action: (state: undefined, formData: FormData) => Promise<unknown>,
  form: FormData,
) {
  try {
    await action(undefined, form);
  } catch {
    // The success path throws NEXT_REDIRECT; ignore and assert the DB.
  }
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await prisma.location.create({
    data: { name: `Action Dojo ${suffix}`, isActive: true, sortOrder: 90 },
  });
  locationId = location.id;
  const discipline = await prisma.discipline.create({
    data: { name: `Action Karate ${suffix}` },
  });
  disciplineId = discipline.id;
  const role = await prisma.role.create({
    data: {
      name: `Action Test Role ${suffix}`,
      permissions: [PERMISSIONS.STUDENTS_EDIT, PERMISSIONS.MEMBERSHIPS_EDIT],
      isSystem: false,
    },
  });
  actorRoleId = role.id;
  const actor = await prisma.user.create({
    data: {
      email: `action-test-${suffix}@example.test`,
      name: "Action Test Actor",
      passwordHash: "not-used",
      roleId: role.id,
    },
  });
  actorId = actor.id;
  mocks.actorId = actor.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.auditLog.deleteMany({ where: { userId: actorId } });
  await prisma.student.deleteMany({
    where: { lastName: { contains: suffix } },
  });
  await prisma.membershipPlan
    .deleteMany({ where: { name: `Action Bulk Plan ${suffix}` } })
    .catch(() => undefined);
  await prisma.discipline
    .deleteMany({ where: { name: `Action Karate ${suffix}` } })
    .catch(() => undefined);
  await prisma.location
    .deleteMany({ where: { name: `Action Dojo ${suffix}` } })
    .catch(() => undefined);
  await prisma.user
    .deleteMany({ where: { id: actorId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { id: actorRoleId } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("attachment upload validation", () => {
  it("rejects over-long display names and file names before storing", async () => {
    mocks.permissions = [PERMISSIONS.STUDENTS_EDIT];
    const student = await prisma.student.create({
      data: { firstName: "LongName", lastName: `Attachment${suffix}` },
    });
    try {
      const form = new FormData();
      form.set("studentId", student.id);
      form.set("displayName", "d".repeat(201));
      form.set(
        "file",
        new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "form.pdf", {
          type: "application/pdf",
        }),
      );
      expect(await addAttachmentAction(undefined, form)).toEqual({
        ok: false,
        message:
          "Keep the file name and display name to 200 characters or fewer.",
      });
      expect(
        await prisma.attachment.count({ where: { entityId: student.id } }),
      ).toBe(0);

      const longFile = new FormData();
      longFile.set("studentId", student.id);
      longFile.set(
        "file",
        new File(
          [new Uint8Array([0x25, 0x50, 0x44, 0x46])],
          "f".repeat(201) + ".pdf",
          { type: "application/pdf" },
        ),
      );
      expect(await addAttachmentAction(undefined, longFile)).toEqual({
        ok: false,
        message:
          "Keep the file name and display name to 200 characters or fewer.",
      });
    } finally {
      await prisma.student.deleteMany({ where: { id: student.id } });
    }
  });
});

describe.skipIf(!hasTestDatabase)("attachment student scoping", () => {
  it("refuses to delete an attachment through another student's record", async () => {
    mocks.permissions = [PERMISSIONS.STUDENTS_EDIT];
    const first = await prisma.student.create({
      data: { firstName: "Attach", lastName: `One${suffix}` },
    });
    const second = await prisma.student.create({
      data: { firstName: "Attach", lastName: `Two${suffix}` },
    });
    const attachment = await prisma.attachment.create({
      data: {
        entityType: "Student",
        entityId: second.id,
        fileName: "form.pdf",
        storageKey: `scoped-attachment-${suffix}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 10,
      },
    });
    try {
      const wrongForm = new FormData();
      wrongForm.append("attachmentId", attachment.id);
      wrongForm.append("studentId", first.id);
      await deleteAttachmentAction(wrongForm);
      expect(
        await prisma.attachment.findUnique({ where: { id: attachment.id } }),
      ).not.toBeNull();

      const rightForm = new FormData();
      rightForm.append("attachmentId", attachment.id);
      rightForm.append("studentId", second.id);
      await deleteAttachmentAction(rightForm);
      expect(
        await prisma.attachment.findUnique({ where: { id: attachment.id } }),
      ).toBeNull();
    } finally {
      await prisma.attachment.deleteMany({
        where: { id: attachment.id },
      });
      await prisma.student.deleteMany({
        where: { id: { in: [first.id, second.id] } },
      });
    }
  });
});

describe.skipIf(!hasTestDatabase)("stale student id handling", () => {
  it("returns invalidValue for stale student and foreign ids instead of throwing", async () => {
    mocks.permissions = [
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.STUDENTS_EDIT,
      PERMISSIONS.MEMBERSHIPS_EDIT,
    ];
    const staleCreate = toFormData({ ...baseFields(), firstName: "Stale" });
    staleCreate.delete("locationIds");
    staleCreate.set("locationIds", "missing-location");
    staleCreate.set("primaryLocationId", "missing-location");
    expect(await createStudentAction(undefined, staleCreate)).toEqual({
      error: "Check the value and try again.",
    });

    const staleUpdate = toFormData({ ...baseFields(), firstName: "Stale" });
    staleUpdate.append("studentId", `missing-student-${suffix}`);
    expect(await updateStudentAction(undefined, staleUpdate)).toEqual({
      error: "Check the value and try again.",
    });

    const statusForm = new FormData();
    statusForm.set("studentId", `missing-student-${suffix}`);
    statusForm.set("status", "ACTIVE");
    await expect(
      updateStudentStatusAction(statusForm),
    ).resolves.toBeUndefined();

    expect(
      await bulkSetStatusAction(
        undefined,
        (() => {
          const data = new FormData();
          data.set("status", "ACTIVE");
          data.append("ids", `missing-student-${suffix}`);
          return data;
        })(),
      ),
    ).toEqual({ ok: false, message: "Check the value and try again." });

    expect(
      await bulkAssignDisciplinesAction(
        undefined,
        (() => {
          const data = new FormData();
          data.append("disciplineIds", disciplineId);
          data.append("ids", `missing-student-${suffix}`);
          return data;
        })(),
      ),
    ).toEqual({ ok: false, message: "Check the value and try again." });

    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Stale Student Plan ${suffix}`,
        planType: "ITEM",
        priceCents: 1000,
        isActive: true,
      },
      select: { id: true },
    });
    try {
      expect(
        await bulkEnrollAction(
          undefined,
          (() => {
            const data = new FormData();
            data.set("planId", plan.id);
            data.append("ids", `missing-student-${suffix}`);
            return data;
          })(),
        ),
      ).toEqual({ ok: false, message: "Check the value and try again." });
    } finally {
      await prisma.membershipPlan.deleteMany({ where: { id: plan.id } });
    }

    const staleDelete = new FormData();
    staleDelete.set("studentId", `missing-student-${suffix}`);
    await expect(deleteStudentAction(staleDelete)).rejects.toThrow(
      "NEXT_REDIRECT",
    );
  });
});

describe.skipIf(!hasTestDatabase)("deleteStudentAction audit", () => {
  it("writes the audit entry only after the delete succeeds and keeps a name snapshot", async () => {
    mocks.permissions = [PERMISSIONS.STUDENTS_DELETE];
    const student = await prisma.student.create({
      data: {
        firstName: "Delete",
        lastName: `Audit${suffix}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const form = new FormData();
    form.set("studentId", student.id);
    try {
      try {
        await deleteStudentAction(form);
      } catch {
        // The success path throws NEXT_REDIRECT; ignore and assert the DB.
      }
      expect(
        await prisma.student.findUnique({ where: { id: student.id } }),
      ).toBeNull();
      const audit = await prisma.auditLog.findFirst({
        where: {
          userId: actorId,
          action: AUDIT_ACTIONS.DELETE_STUDENT,
          entityType: "Student",
          entityId: student.id,
        },
        orderBy: { createdAt: "desc" },
      });
      expect(audit?.meta).toEqual({
        label: `Delete Audit${suffix}`,
      });
    } finally {
      await prisma.auditLog.deleteMany({
        where: { userId: actorId, action: AUDIT_ACTIONS.DELETE_STUDENT },
      });
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
    }
  });

  it("does not write an audit entry when the student cannot be deleted", async () => {
    mocks.permissions = [PERMISSIONS.STUDENTS_DELETE];
    const before = await prisma.auditLog.count({
      where: { userId: actorId, action: AUDIT_ACTIONS.DELETE_STUDENT },
    });
    const form = new FormData();
    form.set("studentId", `missing-student-${suffix}`);
    await expect(deleteStudentAction(form)).rejects.toThrow();
    const after = await prisma.auditLog.count({
      where: { userId: actorId, action: AUDIT_ACTIONS.DELETE_STUDENT },
    });
    expect(after).toBe(before);
  });
});

describe.skipIf(!hasTestDatabase)("student action medical-PHI gate", () => {
  it("strips submitted PHI on create without students:medical", async () => {
    mocks.permissions = [PERMISSIONS.STUDENTS_CREATE];
    const fields = baseFields();
    fields.firstName = "NoMed";
    fields.medicalMedications = "inhaler";
    fields.medicalConditions = "asthma";
    await runAction(createStudentAction, toFormData(fields));

    const student = await prisma.student.findFirst({
      where: { firstName: "NoMed", lastName: `Kid${suffix}` },
    });
    expect(student).not.toBeNull();
    expect(student?.medicalMedications).toBeNull();
    expect(student?.medicalConditions).toBeNull();
  });

  it("preserves stored PHI when a non-medical editor updates the record", async () => {
    // Seed a student WITH PHI (created with the medical permission).
    mocks.permissions = [
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.STUDENTS_MEDICAL,
    ];
    const fields = baseFields();
    fields.firstName = "HasMed";
    fields.medicalMedications = "epipen";
    fields.medicalConditions = "allergy";
    await runAction(createStudentAction, toFormData(fields));
    const seeded = await prisma.student.findFirst({
      where: { firstName: "HasMed", lastName: `Kid${suffix}` },
    });
    expect(seeded?.medicalMedications).toBe("epipen");

    // A STUDENTS_EDIT-only user edits an unrelated field; the form renders no
    // medical inputs, so the submission omits them.
    mocks.permissions = [PERMISSIONS.STUDENTS_EDIT];
    const updateFields = baseFields();
    updateFields.phone = "0400 000 000";
    const form = toFormData(updateFields);
    form.append("studentId", seeded!.id);
    await runAction(updateStudentAction, form);

    const after = await prisma.student.findUnique({
      where: { id: seeded!.id },
    });
    expect(after?.phone).toBe("0400 000 000");
    // PHI survived the edit rather than being nulled out.
    expect(after?.medicalMedications).toBe("epipen");
    expect(after?.medicalConditions).toBe("allergy");
  });

  it("inherits blank guardian contact from the household on create", async () => {
    mocks.permissions = [PERMISSIONS.STUDENTS_CREATE];
    const household = await prisma.household.create({
      data: {
        name: `Action Household ${suffix}`,
        contactName: "Pat Guardian",
        contactEmail: `action-house-${suffix}@example.com`,
        contactPhone: "0400 999 000",
      },
    });

    const fields = baseFields();
    fields.firstName = "Sibling";
    fields.guardianName = "";
    fields.guardianEmail = "";
    fields.guardianPhone = "";
    const form = toFormData(fields);
    form.append("householdId", household.id);
    await runAction(createStudentAction, form);

    const student = await prisma.student.findFirst({
      where: { firstName: "Sibling", lastName: `Kid${suffix}` },
    });
    expect(student?.householdId).toBe(household.id);
    expect(student?.guardianName).toBe("Pat Guardian");
    expect(student?.guardianEmail).toBe(`action-house-${suffix}@example.com`);

    await prisma.household.delete({ where: { id: household.id } });
  });

  it("blocks removing a discipline with belt history until the removal is explicitly confirmed", async () => {
    const judo = await prisma.discipline.create({
      data: { name: `Action Judo ${suffix}` },
    });
    let studentIdForCleanup: string | null = null;
    try {
      const belt = await prisma.beltRangeEntry.create({
        data: {
          disciplineId: judo.id,
          name: "White",
          colorHex: "#ffffff",
          order: 0,
        },
      });
      mocks.permissions = [PERMISSIONS.STUDENTS_CREATE];
      const fields = baseFields();
      fields.firstName = "Guard";
      const createForm = toFormData(fields);
      createForm.append("disciplineIds", judo.id);
      await runAction(createStudentAction, createForm);

      const student = await prisma.student.findFirst({
        where: { firstName: "Guard", lastName: `Kid${suffix}` },
      });
      expect(student).not.toBeNull();
      studentIdForCleanup = student!.id;
      await prisma.studentBelt.create({
        data: {
          studentId: student!.id,
          beltRangeEntryId: belt.id,
          beltName: "White",
          colorHex: "#ffffff",
          awardedAt: new Date(),
        },
      });

      mocks.permissions = [PERMISSIONS.STUDENTS_EDIT];
      const blockedForm = toFormData(fields);
      blockedForm.append("studentId", student!.id);
      const blocked = await updateStudentAction(undefined, blockedForm);
      expect(blocked).toMatchObject({
        fieldErrors: { disciplineIds: expect.any(String) },
      });

      const stillLinked = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: student!.id,
            disciplineId: judo.id,
          },
        },
      });
      expect(stillLinked).not.toBeNull();

      const confirmForm = toFormData(fields);
      confirmForm.append("studentId", student!.id);
      confirmForm.append("confirmDisciplineRemoval", "true");
      await runAction(updateStudentAction, confirmForm);
      const unlinked = await prisma.studentDiscipline.findUnique({
        where: {
          studentId_disciplineId: {
            studentId: student!.id,
            disciplineId: judo.id,
          },
        },
      });
      expect(unlinked).toBeNull();
    } finally {
      if (studentIdForCleanup) {
        await prisma.student
          .delete({ where: { id: studentIdForCleanup } })
          .catch(() => undefined);
      }
      await prisma.discipline
        .delete({ where: { id: judo.id } })
        .catch(() => undefined);
    }
  });

  it("audit-logs bulk status, discipline and enrollment changes with readable metadata", async () => {
    mocks.permissions = [
      PERMISSIONS.STUDENTS_EDIT,
      PERMISSIONS.MEMBERSHIPS_EDIT,
    ];
    const first = await prisma.student.create({
      data: {
        firstName: "Bulk",
        lastName: `One${suffix}`,
        status: "ACTIVE",
      },
    });
    const second = await prisma.student.create({
      data: {
        firstName: "Bulk",
        lastName: `Two${suffix}`,
        status: "ACTIVE",
      },
    });
    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Action Bulk Plan ${suffix}`,
        planType: "RECURRING",
        billingPeriod: "MONTHLY",
        priceCents: 10000,
        isActive: true,
      },
    });
    const studentIds = [first.id, second.id];
    try {
      const statusForm = new FormData();
      statusForm.append("status", "TRIAL");
      for (const id of studentIds) statusForm.append("ids", id);
      expect(await bulkSetStatusAction(undefined, statusForm)).toMatchObject({
        ok: true,
      });
      const statusAudit = await prisma.auditLog.findFirst({
        where: {
          userId: actorId,
          action: AUDIT_ACTIONS.UPDATE_STUDENT_STATUS,
          entityType: "Student",
        },
        orderBy: { createdAt: "desc" },
      });
      expect(statusAudit?.meta).toMatchObject({
        status: "TRIAL",
        count: 2,
        ids: studentIds,
        operational: "bulkStudentStatus",
      });
      const bulkUpdated = await prisma.student.findMany({
        where: { id: { in: studentIds } },
        select: { trialStage: true },
      });
      expect(bulkUpdated.every((row) => row.trialStage === "NEW")).toBe(true);

      const disciplineForm = new FormData();
      disciplineForm.append("disciplineIds", disciplineId);
      for (const id of studentIds) disciplineForm.append("ids", id);
      expect(
        await bulkAssignDisciplinesAction(undefined, disciplineForm),
      ).toMatchObject({ ok: true });
      const disciplineAudit = await prisma.auditLog.findFirst({
        where: {
          userId: actorId,
          action: AUDIT_ACTIONS.UPDATE_STUDENT,
          entityType: "Student",
        },
        orderBy: { createdAt: "desc" },
      });
      expect(disciplineAudit?.meta).toMatchObject({
        disciplines: [disciplineId],
        disciplineNames: [`Action Karate ${suffix}`],
        count: 2,
        ids: studentIds,
        operational: "bulkStudentDisciplines",
      });

      const enrollForm = new FormData();
      enrollForm.append("planId", plan.id);
      for (const id of studentIds) enrollForm.append("ids", id);
      expect(await bulkEnrollAction(undefined, enrollForm)).toMatchObject({
        ok: true,
      });
      const enrollAudit = await prisma.auditLog.findFirst({
        where: {
          userId: actorId,
          action: AUDIT_ACTIONS.CREATE_ENROLLMENT,
          entityType: "Enrollment",
        },
        orderBy: { createdAt: "desc" },
      });
      expect(enrollAudit?.meta).toMatchObject({
        planId: plan.id,
        planName: plan.name,
        count: 2,
        ids: studentIds,
      });
    } finally {
      await prisma.enrollment.deleteMany({
        where: { studentId: { in: studentIds } },
      });
      await prisma.student.deleteMany({ where: { id: { in: studentIds } } });
      await prisma.membershipPlan
        .delete({ where: { id: plan.id } })
        .catch(() => undefined);
    }
  });
});
