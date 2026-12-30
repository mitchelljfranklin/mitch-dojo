import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(async (_permission: string) => ({
    id: "actor-1",
    permissions: [],
  })),
  listInvoicesForExport: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));

vi.mock("@/lib/db/memberships", () => ({
  listInvoicesForExport: mocks.listInvoicesForExport,
}));

vi.mock("@/lib/db/locations", () => ({
  listAssignableLocations: async () => [
    { id: "loc_1", name: "Main Dojo", isActive: true },
  ],
}));

vi.mock("@/lib/settings", () => ({
  getMembershipsSettings: async () => ({ currency: "AUD" }),
}));

const { GET } = await import("./route");

const ROW = {
  number: 9001,
  student: { firstName: "=SUM(A1:A2)", lastName: "Nguyen" },
  location: { name: "+Main Dojo" },
  status: "OPEN",
  isOverdue: true,
  issueDate: new Date(Date.UTC(2026, 0, 1)),
  dueDate: new Date(Date.UTC(2026, 0, 5)),
  financials: { totalCents: 10000, paidCents: 0, balanceCents: 10000 },
};

beforeEach(() => {
  mocks.requirePermission.mockClear();
  mocks.listInvoicesForExport.mockReset();
  mocks.listInvoicesForExport.mockResolvedValue([ROW]);
});

describe("invoices export route", () => {
  it("requires memberships:view", async () => {
    await GET(new Request("http://localhost/api/memberships/invoices/export"));
    expect(mocks.requirePermission).toHaveBeenCalledWith(
      PERMISSIONS.MEMBERSHIPS_VIEW,
    );
  });

  it("forwards status, search and location filters and escapes formula cells", async () => {
    const response = await GET(
      new Request(
        "http://localhost/api/memberships/invoices/export?status=OVERDUE&q=%3DSUM&location=loc_1",
      ),
    );
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.listInvoicesForExport).toHaveBeenCalledWith({
      status: undefined,
      overdueOnly: true,
      studentId: undefined,
      studentName: "=SUM",
      locationId: "loc_1",
    });

    const body = await response.text();
    const lines = body.replace(/^\uFEFF/, "").split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"\'=SUM(A1:A2) Nguyen"');
    expect(lines[1]).toContain('"\'+Main Dojo"');
    expect(lines[1]).toContain('"OVERDUE"');
  });

  it("bounds a long search term to 120 characters like the list page", async () => {
    await GET(
      new Request(
        `http://localhost/api/memberships/invoices/export?q=${"a".repeat(150)}`,
      ),
    );
    const filters = mocks.listInvoicesForExport.mock.calls[0][0];
    expect(filters.studentName).toHaveLength(120);
  });
});
