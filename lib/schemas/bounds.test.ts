import { describe, expect, it } from "vitest";

import {
  credentialsSchema,
  profilePasswordSchema,
  profileUpdateSchema,
  resetPasswordSchema,
  setupAdminSchema,
  userCreateSchema,
} from "./auth";
import {
  learnerChangePasswordSchema,
  learnerInviteAcceptSchema,
  learnerLoginSchema,
  learnerResetPasswordSchema,
} from "./learner-auth";
import {
  attendanceBulkSchema,
  attendanceCsvRowSchema,
  pastAttendanceSchema,
} from "./attendance";
import {
  beltHistoryCsvRowSchema,
  bulkAbsentSchema,
  promotionSchema,
} from "./belt";
import { campaignSchema } from "./campaign";
import { courseFormSchema } from "./course";
import { householdSchema } from "./household";
import { incidentFormSchema } from "./incident";
import {
  EMAIL_MAX_LENGTH,
  ID_MAX_LENGTH,
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PHONE_MAX_LENGTH,
} from "./limits";
import {
  learningPageCreateSchema,
  learningPageUpdateSchema,
  learningRuleInputSchema,
} from "./learning";
import { learningPageRevisionSnapshotSchema } from "@/lib/learning/revisions";
import { locationSchema } from "./location";
import {
  enrollmentCsvRowSchema,
  enrollmentSchema,
  invoiceSchema,
} from "./membership";
import { portalContactSchema } from "./portal";
import { roleSchema } from "./role";
import { studentBaseSchema, studentCsvRowSchema } from "./student";
import { trainerSchema } from "./trainer";
import {
  verificationRecordSchema,
  verificationTypeSchema,
} from "./verification";

const tooLong = (length: number) => "x".repeat(length + 1);

describe("password schemas enforce an upper bound", () => {
  const longPassword = "x".repeat(PASSWORD_MAX_LENGTH + 1);
  const validPassword = "x".repeat(PASSWORD_MAX_LENGTH);

  it.each([
    [
      "credentials",
      credentialsSchema,
      { email: "a@b.co", password: longPassword },
    ],
    [
      "reset",
      resetPasswordSchema,
      { password: longPassword, confirmPassword: longPassword },
    ],
    [
      "profile update",
      profileUpdateSchema,
      { name: "Aiko", email: "a@b.co", currentPassword: longPassword },
    ],
    [
      "profile password",
      profilePasswordSchema,
      {
        currentPassword: "current-password",
        newPassword: longPassword,
        confirmNewPassword: longPassword,
      },
    ],
    [
      "user create",
      userCreateSchema,
      {
        name: "Aiko",
        email: "a@b.co",
        password: longPassword,
        roleId: "role-1",
      },
    ],
    [
      "setup admin",
      setupAdminSchema,
      { name: "Aiko", email: "a@b.co", password: longPassword },
    ],
    [
      "learner login",
      learnerLoginSchema,
      { email: "a@b.co", password: longPassword },
    ],
    [
      "learner invite",
      learnerInviteAcceptSchema,
      { password: longPassword, confirmPassword: longPassword },
    ],
    [
      "learner reset",
      learnerResetPasswordSchema,
      {
        token: "x".repeat(20),
        password: longPassword,
        confirmPassword: longPassword,
      },
    ],
    [
      "learner change",
      learnerChangePasswordSchema,
      {
        currentPassword: "current-password",
        newPassword: longPassword,
        confirmPassword: longPassword,
      },
    ],
  ])("rejects an over-long password for %s", (_label, schema, input) => {
    expect(schema.safeParse(input).success).toBe(false);
  });

  it("accepts a password at the maximum length", () => {
    expect(
      credentialsSchema.safeParse({ email: "a@b.co", password: validPassword })
        .success,
    ).toBe(true);
  });
});

describe("auth free-text bounds", () => {
  it("caps user and admin names", () => {
    expect(
      userCreateSchema.safeParse({
        name: tooLong(NAME_MAX_LENGTH),
        email: "a@b.co",
        password: "long-enough-password",
        roleId: "role-1",
      }).success,
    ).toBe(false);
    expect(
      setupAdminSchema.safeParse({
        name: tooLong(NAME_MAX_LENGTH),
        email: "a@b.co",
        password: "long-enough-password",
      }).success,
    ).toBe(false);
  });
});

describe("student schema bounds", () => {
  const base = {
    firstName: "Aiko",
    lastName: "Tanaka",
    email: "",
    phone: "",
    dateOfBirth: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    guardianName: "",
    guardianEmail: "",
    guardianPhone: "",
    guardianRelationship: "",
    householdId: "",
    medicalMedications: "",
    medicalConditions: "",
    medicalInjuries: "",
    addressLine: "",
    city: "",
    state: "",
    postcode: "",
    country: "",
    status: "TRIAL",
    notes: "",
    locationIds: ["loc-1"],
    primaryLocationId: "loc-1",
    disciplineIds: ["disc-1"],
  };

  it("caps names, contact fields and free text", () => {
    const cases: [string, number][] = [
      ["firstName", NAME_MAX_LENGTH],
      ["lastName", NAME_MAX_LENGTH],
      ["phone", PHONE_MAX_LENGTH],
      ["emergencyContactName", NAME_MAX_LENGTH],
      ["emergencyContactPhone", PHONE_MAX_LENGTH],
      ["guardianName", NAME_MAX_LENGTH],
      ["guardianEmail", EMAIL_MAX_LENGTH],
      ["guardianPhone", PHONE_MAX_LENGTH],
      ["guardianRelationship", NAME_MAX_LENGTH],
      ["householdId", ID_MAX_LENGTH],
      ["medicalMedications", NOTES_MAX_LENGTH],
      ["medicalConditions", NOTES_MAX_LENGTH],
      ["medicalInjuries", NOTES_MAX_LENGTH],
      ["addressLine", 200],
      ["city", 100],
      ["state", 100],
      ["postcode", 20],
      ["notes", NOTES_MAX_LENGTH],
    ];
    for (const [field, max] of cases) {
      expect(
        studentBaseSchema.safeParse({ ...base, [field]: tooLong(max) }).success,
        field,
      ).toBe(false);
    }
    expect(
      studentBaseSchema.safeParse({ ...base, city: "x".repeat(100) }).success,
    ).toBe(true);
  });

  it("caps CSV row free text and location lists", () => {
    for (const [field, max] of [
      ["firstName", NAME_MAX_LENGTH],
      ["lastName", NAME_MAX_LENGTH],
      ["phone", PHONE_MAX_LENGTH],
      ["guardianEmail", EMAIL_MAX_LENGTH],
      ["notes", NOTES_MAX_LENGTH],
      ["primaryLocation", 80],
    ] as [string, number][]) {
      expect(
        studentCsvRowSchema.safeParse({
          firstName: "A",
          lastName: "B",
          [field]: tooLong(max),
        }).success,
        field,
      ).toBe(false);
    }
    expect(
      studentCsvRowSchema.safeParse({
        firstName: "A",
        lastName: "B",
        locations: "x".repeat(2001),
      }).success,
    ).toBe(false);
    expect(
      studentBaseSchema.safeParse({
        ...base,
        locationIds: Array.from({ length: 101 }, (_, i) => `loc-${i}`),
      }).success,
    ).toBe(false);
  });
});

describe("portal schema bounds", () => {
  const long = tooLong(NAME_MAX_LENGTH);
  it("caps contact free-text fields", () => {
    for (const [field, max] of [
      ["phone", PHONE_MAX_LENGTH],
      ["addressLine", 200],
      ["city", 100],
      ["state", 100],
      ["postcode", 20],
      ["emergencyContactName", NAME_MAX_LENGTH],
      ["emergencyContactPhone", PHONE_MAX_LENGTH],
      ["guardianName", NAME_MAX_LENGTH],
      ["guardianEmail", EMAIL_MAX_LENGTH],
      ["guardianPhone", PHONE_MAX_LENGTH],
      ["guardianRelationship", NAME_MAX_LENGTH],
    ] as [string, number][]) {
      expect(
        portalContactSchema.safeParse({ [field]: tooLong(max) }).success,
        field,
      ).toBe(false);
    }
    expect(portalContactSchema.safeParse({ phone: long }).success).toBe(false);
  });
});

describe("course, trainer and verification schema bounds", () => {
  const courseBase = {
    name: "Kids Karate",
    description: "",
    locationId: "loc-1",
    disciplineId: "disc-1",
    trainerId: "",
    isActive: true,
    trainingTimes: [],
  };

  it("caps course description and ids", () => {
    expect(
      courseFormSchema.safeParse({ ...courseBase, description: tooLong(2000) })
        .success,
    ).toBe(false);
    expect(
      courseFormSchema.safeParse({
        ...courseBase,
        locationId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      courseFormSchema.safeParse({
        ...courseBase,
        disciplineId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      courseFormSchema.safeParse({
        ...courseBase,
        trainerId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
  });

  it("caps trainer phone, bio, email and account id", () => {
    const base = {
      name: "Sensei",
      email: "",
      phone: "",
      bio: "",
      isActive: true,
      userId: "",
    };
    expect(
      trainerSchema.safeParse({ ...base, phone: tooLong(PHONE_MAX_LENGTH) })
        .success,
    ).toBe(false);
    expect(
      trainerSchema.safeParse({ ...base, bio: tooLong(2000) }).success,
    ).toBe(false);
    expect(
      trainerSchema.safeParse({ ...base, userId: tooLong(ID_MAX_LENGTH) })
        .success,
    ).toBe(false);
  });

  it("caps verification description, references, notes and ids", () => {
    expect(
      verificationTypeSchema.safeParse({
        name: "First Aid",
        description: tooLong(1000),
      }).success,
    ).toBe(false);
    const record = { trainerId: "t1", typeId: "v1" };
    expect(
      verificationRecordSchema.safeParse({
        ...record,
        trainerId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      verificationRecordSchema.safeParse({
        ...record,
        typeId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      verificationRecordSchema.safeParse({
        ...record,
        referenceNumber: tooLong(120),
      }).success,
    ).toBe(false);
    expect(
      verificationRecordSchema.safeParse({ ...record, notes: tooLong(2000) })
        .success,
    ).toBe(false);
  });
});

describe("incident, belt, membership and attendance schema bounds", () => {
  const incidentBase = {
    title: "Ankle sprain",
    occurredAt: "2026-09-01",
    description: "Landed awkwardly.",
  };

  it("caps incident optional text and ids", () => {
    for (const field of [
      "injuryDescription",
      "treatmentGiven",
      "actionsTaken",
    ]) {
      expect(
        incidentFormSchema.safeParse({
          ...incidentBase,
          [field]: tooLong(NOTES_MAX_LENGTH),
        }).success,
        field,
      ).toBe(false);
    }
    for (const field of ["studentId", "locationId"]) {
      expect(
        incidentFormSchema.safeParse({
          ...incidentBase,
          [field]: tooLong(ID_MAX_LENGTH),
        }).success,
        field,
      ).toBe(false);
    }
  });

  it("caps promotion notes/ids, belt import fields and grading id lists", () => {
    expect(
      promotionSchema.safeParse({
        beltRangeEntryId: "belt-1",
        awardedAt: "2026-09-13",
        notes: tooLong(NOTES_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      promotionSchema.safeParse({
        beltRangeEntryId: tooLong(ID_MAX_LENGTH),
        awardedAt: "2026-09-13",
      }).success,
    ).toBe(false);
    expect(
      beltHistoryCsvRowSchema.safeParse({
        email: tooLong(EMAIL_MAX_LENGTH),
        belt: "White",
        awardedAt: "2026-09-13",
      }).success,
    ).toBe(false);
    expect(
      beltHistoryCsvRowSchema.safeParse({
        belt: tooLong(80),
        awardedAt: "2026-09-13",
      }).success,
    ).toBe(false);
    expect(
      bulkAbsentSchema.safeParse({
        eventId: "e1",
        studentIds: [tooLong(ID_MAX_LENGTH)],
      }).success,
    ).toBe(false);
  });

  it("caps membership ids, enrollment import text and dates", () => {
    expect(
      enrollmentSchema.safeParse({
        studentId: tooLong(ID_MAX_LENGTH),
        planId: "plan-1",
        startDate: "2026-09-13",
      }).success,
    ).toBe(false);
    expect(
      invoiceSchema.safeParse({
        studentId: "stu_1",
        planId: tooLong(ID_MAX_LENGTH),
        issueDate: "2026-12-01",
        dueDate: "2026-12-02",
        items: [{ description: "Item", quantity: 1, unitPrice: "10.00" }],
      }).success,
    ).toBe(false);
    expect(
      enrollmentCsvRowSchema.safeParse({
        firstName: tooLong(NAME_MAX_LENGTH),
        plan: "Adult monthly",
      }).success,
    ).toBe(false);
    expect(
      enrollmentCsvRowSchema.safeParse({
        email: tooLong(EMAIL_MAX_LENGTH),
        plan: "Adult monthly",
      }).success,
    ).toBe(false);
    expect(
      enrollmentCsvRowSchema.safeParse({
        plan: "Adult monthly",
        startDate: "2026-09-13T00:00:00.000Z",
      }).success,
    ).toBe(false);
  });

  it("caps attendance ids and import text", () => {
    expect(
      attendanceBulkSchema.safeParse({
        entries: [{ studentId: tooLong(ID_MAX_LENGTH), status: "PRESENT" }],
      }).success,
    ).toBe(false);
    expect(
      pastAttendanceSchema.safeParse({
        courseId: tooLong(ID_MAX_LENGTH),
        date: "2026-12-27",
      }).success,
    ).toBe(false);
    expect(
      attendanceCsvRowSchema.safeParse({
        date: "2026-12-27",
        course: tooLong(80),
      }).success,
    ).toBe(false);
    expect(
      attendanceCsvRowSchema.safeParse({
        date: "2026-12-27",
        course: "Kids Karate",
        email: tooLong(EMAIL_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      attendanceCsvRowSchema.safeParse({
        date: "2026-12-27",
        course: "Kids Karate",
        firstName: tooLong(NAME_MAX_LENGTH),
      }).success,
    ).toBe(false);
  });
});

describe("learning, household, location, campaign and role schema bounds", () => {
  it("caps learning parent ids and raw JSON payloads", () => {
    expect(
      learningPageCreateSchema.safeParse({
        title: "New page",
        parentId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    const base = {
      title: "White belt",
      menuLabel: "",
      slug: "white-belt",
      summary: "",
      bodyMarkdown: "# White belt",
      kind: "CONTENT",
      parentId: "",
      sortOrder: "0",
      showInMenu: true,
      rules: "[]",
      studentIds: "[]",
    };
    expect(
      learningPageUpdateSchema.safeParse({
        ...base,
        rules: "x".repeat(50_001),
      }).success,
    ).toBe(false);
    expect(
      learningPageUpdateSchema.safeParse({
        ...base,
        studentIds: "x".repeat(50_001),
      }).success,
    ).toBe(false);
    expect(
      learningRuleInputSchema.safeParse({
        disciplineId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      learningPageRevisionSnapshotSchema.safeParse({
        title: "Page",
        menuLabel: null,
        slug: "page",
        summary: null,
        bodyMarkdown: "",
        videoId: null,
        kind: "CONTENT",
        parentId: tooLong(ID_MAX_LENGTH),
        sortOrder: 0,
        showInMenu: true,
        rules: [],
        studentIds: [],
      }).success,
    ).toBe(false);
  });

  it("caps household email, location contact fields, campaign ref and role permissions", () => {
    expect(
      householdSchema.safeParse({
        name: "Family",
        contactEmail: tooLong(EMAIL_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      locationSchema.safeParse({
        name: "Main",
        address: tooLong(200),
      }).success,
    ).toBe(false);
    expect(
      locationSchema.safeParse({
        name: "Main",
        phone: tooLong(PHONE_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      locationSchema.safeParse({
        name: "Main",
        email: tooLong(EMAIL_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      campaignSchema.safeParse({
        subject: "Hi",
        body: "Hello",
        audienceType: "ALL",
        audienceRefId: tooLong(ID_MAX_LENGTH),
      }).success,
    ).toBe(false);
    expect(
      roleSchema.safeParse({
        name: "Coach",
        permissions: [tooLong(100)],
      }).success,
    ).toBe(false);
    expect(
      roleSchema.safeParse({
        name: "Coach",
        permissions: Array.from({ length: 501 }, (_, i) => `p${i}`),
      }).success,
    ).toBe(false);
  });
});
