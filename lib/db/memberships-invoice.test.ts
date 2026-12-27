import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invoiceAggregate: vi.fn(),
  invoiceCreate: vi.fn(),
  planFindUnique: vi.fn(),
  getMembershipsSettings: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    invoice: {
      aggregate: mocks.invoiceAggregate,
      create: mocks.invoiceCreate,
    },
    membershipPlan: { findUnique: mocks.planFindUnique },
  },
}));
vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: mocks.getMembershipsSettings,
}));

const { createInvoice } = await import("./memberships");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.invoiceAggregate.mockResolvedValue({ _max: { number: 9044 } });
  mocks.invoiceCreate.mockImplementation(async (args: { data: unknown }) => ({
    id: "inv1",
    number: (args.data as { number: number }).number,
  }));
  mocks.getMembershipsSettings.mockResolvedValue({
    taxRatePercent: 10,
    taxLabel: "GST",
  });
});

describe("createInvoice", () => {
  it("computes tax from custom line items and snapshots the label", async () => {
    await createInvoice({
      studentId: "s1",
      items: [
        { description: "Uniform", quantity: 2, unitPriceCents: 5000 },
        { description: "Grading fee", quantity: 1, unitPriceCents: 6500 },
      ],
      issueDate: new Date("2026-12-27T00:00:00.000Z"),
      dueDate: new Date("2027-01-10T00:00:00.000Z"),
      notes: null,
    });
    expect(mocks.invoiceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          number: 9045,
          taxCents: 1650,
          taxLabel: "GST",
          items: {
            create: [
              {
                description: "Uniform",
                quantity: 2,
                unitPriceCents: 5000,
              },
              {
                description: "Grading fee",
                quantity: 1,
                unitPriceCents: 6500,
              },
            ],
          },
        }),
      }),
    );
  });

  it("rejects an amount that would overflow a 32-bit integer column", async () => {
    await expect(
      createInvoice({
        studentId: "s1",
        items: [
          {
            description: "Huge fee",
            quantity: 999,
            unitPriceCents: 99_999_999,
          },
        ],
        issueDate: new Date("2026-12-27T00:00:00.000Z"),
        dueDate: new Date("2027-01-10T00:00:00.000Z"),
        notes: null,
      }),
    ).rejects.toThrow("exceeds the supported limit");
    expect(mocks.invoiceCreate).not.toHaveBeenCalled();
  });

  it("keeps the plan-based path when no items are supplied", async () => {
    mocks.planFindUnique.mockResolvedValue({
      name: "Monthly plan",
      priceCents: 9000,
    });
    await createInvoice({
      studentId: "s1",
      planId: "p1",
      issueDate: new Date("2026-12-27T00:00:00.000Z"),
      dueDate: new Date("2027-01-10T00:00:00.000Z"),
      notes: null,
    });
    expect(mocks.invoiceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taxCents: 900,
          items: {
            create: [
              {
                description: "Monthly plan",
                quantity: 1,
                unitPriceCents: 9000,
              },
            ],
          },
        }),
      }),
    );
  });
});
