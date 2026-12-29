import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auditLog: { findMany: vi.fn(), count: vi.fn() },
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
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks }));

const { exportAuditLogs, listAuditLogs } = await import("./audit");

beforeEach(() => {
  vi.clearAllMocks();
  for (const group of Object.values(mocks)) {
    for (const fn of Object.values(group)) {
      fn.mockResolvedValue([]);
    }
  }
  mocks.auditLog.count.mockResolvedValue(0);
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
    ]);
    const result = await listAuditLogs();
    expect(result.entries.map((entry) => [entry.id, entry.entityName])).toEqual(
      [
        ["log-a", "gone@example.test"],
        ["log-b", "Deleted Family"],
        ["log-c", null],
      ],
    );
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
});
