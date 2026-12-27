import { describe, expect, it } from "vitest";

import {
  calendarBreakIdSchema,
  calendarBreakSchema,
} from "@/lib/schemas/location-break";

const base = {
  name: "Christmas closure",
  locationId: "",
  startDate: "2026-12-24",
  endDate: "2027-01-02",
  notes: "",
};

describe("calendarBreakSchema", () => {
  it("accepts a valid range and treats empty optional fields as absent", () => {
    const parsed = calendarBreakSchema.parse(base);
    expect(parsed).toEqual({
      name: "Christmas closure",
      locationId: null,
      startDate: "2026-12-24",
      endDate: "2027-01-02",
      notes: null,
    });
  });

  it("keeps a location id when one is chosen", () => {
    const parsed = calendarBreakSchema.parse({ ...base, locationId: "loc-1" });
    expect(parsed.locationId).toBe("loc-1");
  });

  it("accepts a single-day closure", () => {
    const parsed = calendarBreakSchema.parse({
      ...base,
      startDate: "2026-12-25",
      endDate: "2026-12-25",
    });
    expect(parsed.startDate).toBe(parsed.endDate);
  });

  it("rejects an end date before the start date", () => {
    const result = calendarBreakSchema.safeParse({
      ...base,
      startDate: "2026-12-31",
      endDate: "2026-12-24",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("endBeforeStart");
  });

  it("rejects impossible and malformed dates", () => {
    for (const invalid of ["2026-02-31", "2026-13-01", "nonsense", ""]) {
      const result = calendarBreakSchema.safeParse({
        ...base,
        startDate: invalid,
      });
      expect(result.success, invalid).toBe(false);
      expect(result.error?.issues[0]?.message).toBe("invalidDate");
    }
  });

  it("requires a name", () => {
    const result = calendarBreakSchema.safeParse({ ...base, name: "   " });
    expect(result.success).toBe(false);
  });

  it("bounds location ids, notes and break ids", () => {
    expect(
      calendarBreakSchema.safeParse({ ...base, locationId: "x".repeat(65) })
        .success,
    ).toBe(false);
    expect(
      calendarBreakSchema.safeParse({ ...base, notes: "x".repeat(501) })
        .success,
    ).toBe(false);
    expect(
      calendarBreakSchema.safeParse({ ...base, notes: "x".repeat(500) })
        .success,
    ).toBe(true);
    expect(
      calendarBreakIdSchema.safeParse({ breakId: "x".repeat(65) }).success,
    ).toBe(false);
    expect(calendarBreakIdSchema.safeParse({ breakId: "" }).success).toBe(
      false,
    );
  });
});
