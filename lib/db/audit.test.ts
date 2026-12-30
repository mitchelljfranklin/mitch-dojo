import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auditLog: { findMany: vi.fn(), count: vi.fn(), create: vi.fn() },
  user: { findMany: vi.fn() },
  role: { findMany: vi.fn() },
  student: { findMany: vi.fn() },
  location: { findMany: vi.fn() },
  trainer: { findMany: vi.fn() },
  course: { findMany: vi.fn() },
  calendarBreak: { findMany: vi.fn() },
  classSession: { findMany: vi.fn() },
  beltRangeEntry: { findMany: vi.fn() },
  studentBelt: { findMany: vi.fn() },
  incident: { findMany: vi.fn() },
  learningPage: { findMany: vi.fn() },
  learnerAccount: { findMany: vi.fn() },
  learnerInvite: { findMany: vi.fn() },
  household: { findMany: vi.fn() },
  invoice: { findMany: vi.fn() },
  payment: { findMany: vi.fn() },
  membershipPlan: { findMany: vi.fn() },
  enrollment: { findMany: vi.fn() },
  notificationLog: { findMany: vi.fn() },
  discipline: { findMany: vi.fn() },
  verificationType: { findMany: vi.fn() },
  gradingEvent: { findMany: vi.fn() },
  emailCampaign: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks }));

const {
  exportAuditLogs,
  listAuditLogs,
  listAuditTrailForEntity,
  logSystemAudit,
} = await import("./audit");

beforeEach(() => {
  vi.clearAllMocks();
  for (const group of Object.values(mocks)) {
    for (const fn of Object.values(group)) {
      fn.mockResolvedValue([]);
    }
  }
  mocks.auditLog.count.mockResolvedValue(0);
});

describe("logSystemAudit", () => {
  it("marks anonymous/system events with the system actor flag", async () => {
    await logSystemAudit("WEBSITE_BOOKING", "Student", "student-1", {
      outcome: "created",
    });
    expect(mocks.auditLog.create).toHaveBeenCalledWith({
      data: {
        userId: null,
        systemActor: true,
        action: "WEBSITE_BOOKING",
        entityType: "Student",
        entityId: "student-1",
        meta: { outcome: "created" },
      },
    });
  });
});

describe("listAuditLogs entity labels", () => {
  it("resolves learning entities and falls back to meta snapshots for deleted records", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-1",
        action: "UPDATE_LEARNING_PAGE",
        entityType: "LearningPage",
        entityId: "page-1",
        meta: { title: "Updated title" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
      {
        id: "log-2",
        action: "DELETE_LEARNING_PAGE",
        entityType: "LearningPage",
        entityId: "deleted-page",
        meta: { title: "Deleted page title" },
        createdAt: new Date("2026-12-29T00:01:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
      {
        id: "log-3",
        action: "SEND_LEARNER_INVITE",
        entityType: "Household",
        entityId: "hh-1",
        meta: { email: "family@example.test" },
        createdAt: new Date("2026-12-29T00:02:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
      {
        id: "log-4",
        action: "DISABLE_LEARNER_ACCOUNT",
        entityType: "LearnerAccount",
        entityId: "account-1",
        meta: { email: "learner@example.test" },
        createdAt: new Date("2026-12-29T00:03:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
      {
        id: "log-5",
        action: "REVOKE_LEARNER_INVITE",
        entityType: "LearnerInvite",
        entityId: "invite-1",
        meta: { email: "revoked@example.test" },
        createdAt: new Date("2026-12-29T00:04:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
    ]);
    mocks.learningPage.findMany.mockResolvedValue([
      { id: "page-1", title: "Curriculum" },
    ]);
    mocks.household.findMany.mockResolvedValue([
      { id: "hh-1", name: "Patel Household" },
    ]);
    mocks.learnerAccount.findMany.mockResolvedValue([
      { id: "account-1", email: "learner@example.test" },
    ]);
    mocks.learnerInvite.findMany.mockResolvedValue([]);

    const result = await listAuditLogs();
    const labels = Object.fromEntries(
      result.entries.map((entry) => [
        entry.id,
        { name: entry.entityName, exists: entry.entityExists },
      ]),
    );
    expect(labels).toEqual({
      "log-1": { name: "Curriculum", exists: true },
      "log-2": { name: "Deleted page title", exists: false },
      "log-3": { name: "Patel Household", exists: true },
      "log-4": { name: "learner@example.test", exists: true },
      "log-5": { name: "revoked@example.test", exists: false },
    });
  });

  it("uses metadata snapshots for deleted accounts/households and ignores empty values", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-a",
        action: "DELETE_LEARNER_ACCOUNT",
        entityType: "LearnerAccount",
        entityId: "account-deleted",
        meta: { email: "gone@example.test" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-b",
        action: "UPDATE_STUDENT",
        entityType: "Household",
        entityId: "hh-deleted",
        meta: { deleted: true, name: "Deleted Family" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-c",
        action: "UPDATE_LEARNING_PAGE",
        entityType: "LearningPage",
        entityId: "page-empty-meta",
        meta: { title: "   " },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-d",
        action: "UPDATE_STUDENT",
        entityType: "Household",
        entityId: "hh-created",
        meta: { created: "Created Family" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-e",
        action: "UPDATE_STUDENT",
        entityType: "Household",
        entityId: "hh-updated",
        meta: { updated: "Updated Family" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    const result = await listAuditLogs();
    expect(result.entries.map((entry) => [entry.id, entry.entityName])).toEqual(
      [
        ["log-a", "gone@example.test"],
        ["log-b", "Deleted Family"],
        ["log-c", null],
        ["log-d", "Created Family"],
        ["log-e", "Updated Family"],
      ],
    );
  });

  it("distinguishes system actors from deleted users", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-system",
        action: "WEBSITE_BOOKING",
        entityType: "Student",
        entityId: "student-1",
        meta: { outcome: "created" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        systemActor: true,
        user: null,
      },
      {
        id: "log-deleted",
        action: "CREATE_STUDENT",
        entityType: "Student",
        entityId: "student-2",
        meta: null,
        createdAt: new Date("2026-12-29T00:01:00.000Z"),
        systemActor: false,
        user: null,
      },
    ]);
    const result = await listAuditLogs();
    expect(
      result.entries.map((entry) => ({
        id: entry.id,
        systemActor: entry.systemActor,
        user: entry.user,
      })),
    ).toEqual([
      {
        id: "log-system",
        systemActor: true,
        user: { id: "", name: "" },
      },
      {
        id: "log-deleted",
        systemActor: false,
        user: { id: "", name: "" },
      },
    ]);
  });

  it("redacts sensitive legacy Incident and Household metadata on read", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-incident",
        action: "CLOSE_INCIDENT",
        entityType: "Incident",
        entityId: "inc-1",
        meta: {
          status: "CLOSED",
          title: "Private injury title",
          closingNote: "Private closing note",
        },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-household",
        action: "UPDATE_STUDENT",
        entityType: "Household",
        entityId: "hh-1",
        meta: {
          updated: "Smiths",
          notesChanged: true,
          previousNotes: "Private pickup note",
          hasNotes: true,
        },
        createdAt: new Date("2026-12-29T00:01:00.000Z"),
        user: null,
      },
    ]);

    const result = await listAuditLogs();

    expect(
      result.entries.find((entry) => entry.id === "log-incident")?.meta,
    ).toEqual({ status: "CLOSED" });
    expect(
      result.entries.find((entry) => entry.id === "log-household")?.meta,
    ).toEqual({ updated: "Smiths", notesChanged: true, hasNotes: true });
  });

  it("redacts legacy metadata from exports and entity trails while preserving non-sensitive titles", async () => {
    const rows = [
      {
        id: "log-incident",
        action: "CLOSE_INCIDENT",
        entityType: "Incident",
        entityId: "inc-1",
        meta: {
          status: "CLOSED",
          title: "Private injury title",
          closingNote: "Private closing note",
        },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-household",
        action: "UPDATE_STUDENT",
        entityType: "Household",
        entityId: "hh-1",
        meta: {
          updated: "Smiths",
          notesChanged: true,
          previousNotes: "Private pickup note",
          hasNotes: true,
        },
        createdAt: new Date("2026-12-29T00:01:00.000Z"),
        user: null,
      },
      {
        id: "log-page",
        action: "UPDATE_LEARNING_PAGE",
        entityType: "LearningPage",
        entityId: "page-1",
        meta: { title: "Public page title" },
        createdAt: new Date("2026-12-29T00:02:00.000Z"),
        user: null,
      },
    ];
    mocks.auditLog.findMany.mockResolvedValue(rows);

    const exported = await exportAuditLogs();

    expect(exported.find((entry) => entry.id === "log-incident")?.meta).toEqual(
      { status: "CLOSED" },
    );
    expect(
      exported.find((entry) => entry.id === "log-household")?.meta,
    ).toEqual({ updated: "Smiths", notesChanged: true, hasNotes: true });
    expect(exported.find((entry) => entry.id === "log-page")?.meta).toEqual({
      title: "Public page title",
    });

    mocks.auditLog.findMany.mockResolvedValueOnce([rows[0]]);
    const trail = await listAuditTrailForEntity("Incident", "inc-1");
    expect(trail[0]?.meta).toEqual({ status: "CLOSED" });
  });

  it("resolves existing linked entity types so their audit links stay active", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-invoice",
        action: "VOID_INVOICE",
        entityType: "Invoice",
        entityId: "invoice-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-payment",
        action: "RECORD_PAYMENT",
        entityType: "Payment",
        entityId: "invoice-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-email",
        action: "RETRY_EMAIL_SEND",
        entityType: "NotificationLog",
        entityId: "mail-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-discipline",
        action: "UPDATE_DISCIPLINE",
        entityType: "Discipline",
        entityId: "disc-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    mocks.invoice.findMany.mockResolvedValue([
      { id: "invoice-1", number: 1042 },
    ]);
    mocks.notificationLog.findMany.mockResolvedValue([
      { id: "mail-1", subject: "Welcome", sentTo: "a@b.c", type: "TEST" },
    ]);
    mocks.discipline.findMany.mockResolvedValue([
      { id: "disc-1", name: "Karate" },
    ]);
    const result = await listAuditLogs();
    expect(
      result.entries.map((entry) => [
        entry.id,
        entry.entityName,
        entry.entityExists,
      ]),
    ).toEqual([
      ["log-invoice", "Invoice #1042", true],
      ["log-payment", "Invoice #1042", true],
      ["log-email", "Welcome", true],
      ["log-discipline", "Karate", true],
    ]);
  });

  it("uses the payment snapshot label after a payment is deleted", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-deleted-payment",
        action: "DELETE_PAYMENT",
        entityType: "Payment",
        entityId: "pay-deleted",
        meta: { label: "Invoice #1042 payment", invoiceId: "invoice-1" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: { id: "staff-1", name: "Staff" },
      },
    ]);
    const result = await listAuditLogs();
    expect(result.entries[0]).toMatchObject({
      entityName: "Invoice #1042 payment",
      entityExists: false,
    });
  });

  it("resolves legacy name/number identifiers and previously unhandled record types", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-discipline-name",
        action: "CREATE_DISCIPLINE",
        entityType: "Discipline",
        entityId: "Karate",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-plan-name",
        action: "CREATE_MEMBERSHIP_PLAN",
        entityType: "MembershipPlan",
        entityId: "Monthly",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-invoice-number",
        action: "CREATE_INVOICE",
        entityType: "Invoice",
        entityId: "#9045",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-enrollment-plan",
        action: "CREATE_ENROLLMENT",
        entityType: "Enrollment",
        entityId: "plan-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-campaign",
        action: "CREATE_CAMPAIGN",
        entityType: "EmailCampaign",
        entityId: "camp-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-grading",
        action: "UPDATE_GRADING_EVENT",
        entityType: "GradingEvent",
        entityId: "grading-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-verification",
        action: "UPDATE_VERIFICATION_TYPE",
        entityType: "VerificationType",
        entityId: "verify-1",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    mocks.discipline.findMany.mockResolvedValue([{ id: "d1", name: "Karate" }]);
    mocks.membershipPlan.findMany.mockResolvedValue([
      { id: "plan-1", name: "Monthly" },
    ]);
    mocks.invoice.findMany.mockResolvedValue([
      { id: "invoice-1", number: 9045 },
    ]);
    mocks.enrollment.findMany.mockResolvedValue([
      {
        id: "enr-1",
        studentId: "student-1",
        planId: "plan-1",
        student: { firstName: "Maya", lastName: "Patel" },
        plan: { name: "Monthly" },
      },
    ]);
    mocks.emailCampaign.findMany.mockResolvedValue([
      { id: "camp-1", subject: "Spring news" },
    ]);
    mocks.gradingEvent.findMany.mockResolvedValue([
      { id: "grading-1", name: "Winter grading" },
    ]);
    mocks.verificationType.findMany.mockResolvedValue([
      { id: "verify-1", name: "First aid" },
    ]);

    const result = await listAuditLogs();
    expect(
      result.entries.map((entry) => [
        entry.id,
        entry.entityName,
        entry.entityExists,
      ]),
    ).toEqual([
      ["log-discipline-name", "Karate", true],
      ["log-plan-name", "Monthly", true],
      ["log-invoice-number", "Invoice #9045", true],
      ["log-enrollment-plan", "Monthly", true],
      ["log-campaign", "Spring news", true],
      ["log-grading", "Winter grading", true],
      ["log-verification", "First aid", true],
    ]);
  });

  it("resolves legacy promotion rows through their metadata student snapshot", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-legacy-promotion",
        action: "RECORD_PROMOTION",
        entityType: "StudentBelt",
        entityId: "belt-entry-1",
        meta: { studentId: "student-1" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    mocks.studentBelt.findMany.mockImplementation(
      async (args: { where?: { OR?: unknown } }) =>
        args.where?.OR
          ? [
              {
                studentId: "student-1",
                beltRangeEntryId: "belt-entry-1",
                beltName: "Yellow",
                student: { firstName: "Maya", lastName: "Patel" },
              },
            ]
          : [],
    );
    const result = await listAuditLogs();
    expect(result.entries[0]).toMatchObject({
      entityName: "Maya Patel — Yellow",
      entityExists: true,
    });
  });

  it("resolves legacy user email entity ids to the user's name", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-legacy-user",
        action: "CREATE_USER",
        entityType: "User",
        entityId: "Legacy@Example.Test",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    mocks.user.findMany.mockResolvedValue([
      { id: "user-1", name: "Legacy Staff", email: "legacy@example.test" },
    ]);
    const result = await listAuditLogs();
    expect(result.entries[0]).toMatchObject({
      entityName: "Legacy Staff",
      entityExists: true,
    });
  });

  it("matches legacy user email ids against mixed-case stored emails", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-mixed-case-user",
        action: "CREATE_USER",
        entityType: "User",
        entityId: "John.Doe@Example.com",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    const storedUser = {
      id: "user-2",
      name: "Mixed Case Staff",
      email: "John.Doe@Example.com",
    };
    mocks.user.findMany.mockImplementation(
      async (args: {
        where?: {
          OR?: {
            id?: { in?: string[] };
            email?: { equals?: string; mode?: string };
          }[];
        };
      }) => {
        const clauses = args.where?.OR ?? [];
        const matched = clauses.some((clause) => {
          if (clause.id?.in?.includes(storedUser.id)) return true;
          if (!clause.email || typeof clause.email.equals !== "string") {
            return false;
          }
          return clause.email.mode === "insensitive"
            ? clause.email.equals.toLowerCase() ===
                storedUser.email.toLowerCase()
            : clause.email.equals === storedUser.email;
        });
        return matched ? [storedUser] : [];
      },
    );
    const result = await listAuditLogs();
    expect(result.entries[0]).toMatchObject({
      entityName: "Mixed Case Staff",
      entityExists: true,
    });
  });

  it("falls back to snapshots for user and trainer entries", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-user",
        action: "CREATE_USER",
        entityType: "User",
        entityId: "gone-user",
        meta: { name: "Former Staff", email: "staff@example.test" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-trainer",
        action: "DELETE_VERIFICATION",
        entityType: "Trainer",
        entityId: null,
        meta: { trainerName: "Sensei One" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    const result = await listAuditLogs();
    expect(result.entries.map((entry) => entry.entityName)).toEqual([
      "Former Staff",
      "Sensei One",
    ]);
  });

  it("applies the same entity labels to exported audit rows", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-export",
        action: "UPDATE_LEARNING_PAGE",
        entityType: "LearningPage",
        entityId: "page-export",
        meta: { title: "Export Page" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    mocks.learningPage.findMany.mockResolvedValue([
      { id: "page-export", title: "Export Page" },
    ]);
    const exported = await exportAuditLogs();
    expect(exported[0]).toMatchObject({
      entityName: "Export Page",
      entityExists: true,
    });
  });

  it("resolves legacy belt names only when one discipline matches", async () => {
    mocks.auditLog.findMany.mockResolvedValue([
      {
        id: "log-ambiguous-belt",
        action: "UPDATE_BELT_RANGE",
        entityType: "BeltRangeEntry",
        entityId: "Yellow",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-meta-belt",
        action: "UPDATE_BELT_RANGE",
        entityType: "BeltRangeEntry",
        entityId: "White",
        meta: { disciplineId: "d-jujitsu" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-deleted-discipline-belt",
        action: "UPDATE_BELT_RANGE",
        entityType: "BeltRangeEntry",
        entityId: "Blue",
        meta: { disciplineId: "d-jujitsu" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-snapshot-belt",
        action: "DELETE_BELT_LEVEL",
        entityType: "BeltRangeEntry",
        entityId: "old-belt-id",
        meta: { name: "Blue", disciplineId: "d-karate" },
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
      {
        id: "log-unique-belt",
        action: "UPDATE_BELT_RANGE",
        entityType: "BeltRangeEntry",
        entityId: "Green",
        meta: null,
        createdAt: new Date("2026-12-29T00:00:00.000Z"),
        user: null,
      },
    ]);
    mocks.beltRangeEntry.findMany.mockResolvedValue([
      {
        id: "b1",
        name: "Yellow",
        disciplineId: "d-karate",
        discipline: { name: "Karate" },
      },
      {
        id: "b2",
        name: "Yellow",
        disciplineId: "d-jujitsu",
        discipline: { name: "Jujitsu" },
      },
      {
        id: "b3",
        name: "White",
        disciplineId: "d-karate",
        discipline: { name: "Karate" },
      },
      {
        id: "b4",
        name: "White",
        disciplineId: "d-jujitsu",
        discipline: { name: "Jujitsu" },
      },
      {
        id: "b5",
        name: "Green",
        disciplineId: "d-karate",
        discipline: { name: "Karate" },
      },
      {
        id: "b6",
        name: "Blue",
        disciplineId: "d-karate",
        discipline: { name: "Karate" },
      },
    ]);
    const result = await listAuditLogs();
    expect(
      result.entries.map((entry) => [
        entry.id,
        entry.entityName,
        entry.entityExists,
      ]),
    ).toEqual([
      ["log-ambiguous-belt", null, false],
      ["log-meta-belt", "White (Jujitsu)", true],
      ["log-deleted-discipline-belt", null, false],
      ["log-snapshot-belt", "Blue (Karate)", true],
      ["log-unique-belt", "Green (Karate)", true],
    ]);
  });
});
