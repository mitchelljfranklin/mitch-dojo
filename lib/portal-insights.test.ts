import { describe, expect, it } from "vitest";

import {
  buildPortalChecklist,
  countOverdueInvoices,
  getMissingContactFields,
} from "./portal-insights";

describe("getMissingContactFields", () => {
  it("flags blank email and phone values", () => {
    expect(getMissingContactFields({ email: "  ", phone: null })).toEqual([
      "email",
      "phone",
    ]);
  });

  it("returns nothing when both are present", () => {
    expect(
      getMissingContactFields({
        email: "member@example.com",
        phone: "0400 000 000",
      }),
    ).toEqual([]);
  });

  it("counts guardian contact details for guardian-only minors", () => {
    expect(
      getMissingContactFields({
        email: null,
        phone: null,
        guardianEmail: "guardian@example.com",
        guardianPhone: "0412 345 678",
      }),
    ).toEqual([]);
    expect(
      getMissingContactFields({
        email: null,
        phone: null,
        guardianEmail: "guardian@example.com",
        guardianPhone: null,
      }),
    ).toEqual(["phone"]);
    expect(
      getMissingContactFields({
        email: "member@example.com",
        phone: null,
        guardianEmail: null,
        guardianPhone: null,
      }),
    ).toEqual(["phone"]);
  });
});

describe("buildPortalChecklist", () => {
  it("orders agreements, balance and contact items", () => {
    const items = buildPortalChecklist({
      agreementStatuses: [
        { signed: false, reSignRequired: true },
        { signed: false, reSignRequired: false },
        { signed: true, reSignRequired: false },
      ],
      outstandingCents: 4500,
      overdueCount: 1,
      contact: { email: "member@example.com", phone: "" },
    });
    expect(items).toEqual([
      { kind: "agreements", pendingCount: 2, updatedCount: 1 },
      { kind: "balance", outstandingCents: 4500, overdueCount: 1 },
      { kind: "contact", missing: ["phone"] },
    ]);
  });

  it("is empty when everything is in order", () => {
    expect(
      buildPortalChecklist({
        agreementStatuses: [{ signed: true, reSignRequired: false }],
        outstandingCents: 0,
        overdueCount: 0,
        contact: { email: "a@b.co", phone: "123" },
      }),
    ).toEqual([]);
  });
});

describe("countOverdueInvoices", () => {
  const today = new Date("2026-01-10T00:00:00.000Z");
  it("counts only open invoices with a balance past due", () => {
    expect(
      countOverdueInvoices(
        [
          {
            status: "OPEN",
            dueDate: new Date("2026-01-09T00:00:00.000Z"),
            totalCents: 1000,
            paidCents: 0,
          },
          {
            status: "OPEN",
            dueDate: new Date("2026-01-09T00:00:00.000Z"),
            totalCents: 1000,
            paidCents: 1000,
          },
          {
            status: "PAID",
            dueDate: new Date("2026-01-01T00:00:00.000Z"),
            totalCents: 1000,
            paidCents: 1000,
          },
          {
            status: "OPEN",
            dueDate: new Date("2026-01-11T00:00:00.000Z"),
            totalCents: 1000,
            paidCents: 0,
          },
        ],
        today,
      ),
    ).toBe(1);
  });
});
