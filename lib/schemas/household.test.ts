import { describe, expect, it } from "vitest";

import {
  HOUSEHOLD_PORTAL_STATES,
  householdSchema,
  parseHouseholdPortalState,
} from "./household";

describe("householdSchema", () => {
  it("normalises empty optional fields to null and keeps notes", () => {
    const result = householdSchema.safeParse({
      name: "  Bennett Family  ",
      contactName: " Sarah Bennett ",
      contactEmail: "",
      contactPhone: " ",
      notes: " Pickup at 5pm ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Bennett Family");
      expect(result.data.contactName).toBe("Sarah Bennett");
      expect(result.data.contactEmail).toBeNull();
      expect(result.data.contactPhone).toBeNull();
      expect(result.data.notes).toBe("Pickup at 5pm");
    }
  });

  it("rejects a blank name or invalid email", () => {
    expect(
      householdSchema.safeParse({ name: "  ", contactEmail: "" }).success,
    ).toBe(false);
    expect(
      householdSchema.safeParse({
        name: "Family",
        contactEmail: "not-an-email",
      }).success,
    ).toBe(false);
  });
});

describe("parseHouseholdPortalState", () => {
  it("accepts known states and falls back to all", () => {
    for (const state of HOUSEHOLD_PORTAL_STATES) {
      expect(parseHouseholdPortalState(state)).toBe(state);
    }
    expect(parseHouseholdPortalState("bogus")).toBe("all");
    expect(parseHouseholdPortalState(undefined)).toBe("all");
  });
});

describe("householdSchema studentIds", () => {
  it("defaults to no selected students and trims ids", () => {
    const result = householdSchema.safeParse({
      name: "Family",
      studentIds: [" s1 ", "s2"],
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.studentIds).toEqual(["s1", "s2"]);
    const empty = householdSchema.safeParse({ name: "Family" });
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.studentIds).toEqual([]);
  });
});
