import { afterAll, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  logAudit: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: "test-actor",
    permissions: [],
  }),
  getCurrentUser: async () => ({ id: "test-actor" }),
}));

vi.mock("@/lib/db/audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/audit")>();
  return { ...actual, logAudit: mocks.logAudit };
});

const { updateCalendarBreakAction, deleteCalendarBreakAction } =
  await import("@/lib/actions/location-breaks");
const { updateLocationAction } = await import("@/lib/actions/locations");
const { prisma } = await import("@/lib/prisma");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

afterAll(async () => {
  if (hasTestDatabase) await prisma.$disconnect();
});

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.append(key, value);
  return data;
}

const VALID_BREAK = {
  name: "Closure",
  locationId: "",
  startDate: "2026-12-24",
  endDate: "2026-12-26",
  notes: "",
};

describe.skipIf(!hasTestDatabase)(
  "location and break action validation",
  () => {
    it("rejects invalid and missing location ids without throwing", async () => {
      const invalid = await updateLocationAction(
        undefined,
        form({
          locationId: "",
          name: "Dojo",
          address: "",
          phone: "",
          email: "",
          isActive: "on",
          sortOrder: "0",
        }),
      );
      expect(invalid).toEqual({
        error: "Check the location details and try again.",
      });

      const missing = await updateLocationAction(
        undefined,
        form({
          locationId: "missing-location-id",
          name: "Dojo",
          address: "",
          phone: "",
          email: "",
          isActive: "on",
          sortOrder: "0",
        }),
      );
      expect(missing).toEqual({ error: "That location no longer exists." });
    });

    it("rejects invalid and missing break ids on update", async () => {
      expect(
        await updateCalendarBreakAction(
          undefined,
          form({ ...VALID_BREAK, breakId: "" }),
        ),
      ).toEqual({ error: "Check the break details and try again." });
      expect(
        await updateCalendarBreakAction(
          undefined,
          form({ ...VALID_BREAK, breakId: "missing-break-id" }),
        ),
      ).toEqual({ error: "That break no longer exists." });
    });

    it("skips audit writes when deleting an invalid or unknown break", async () => {
      mocks.logAudit.mockClear();
      await deleteCalendarBreakAction(form({ breakId: "" }));
      await deleteCalendarBreakAction(form({ breakId: "missing-break-id" }));
      expect(mocks.logAudit).not.toHaveBeenCalled();
    });
  },
);
