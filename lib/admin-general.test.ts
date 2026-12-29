import { describe, expect, it } from "vitest";

import { isOrganizationFormDirty } from "./admin-general";

const SAVED = {
  name: "Sakura Martial Arts",
  supportEmail: "hello@sakura.test",
  defaultCountry: "AU",
  defaultLocale: "en",
  bookingHeadline: "Book a free trial class",
  bookingDescription: "Try a class.",
  learningEnabled: true,
};

describe("isOrganizationFormDirty", () => {
  it("is clean when every field matches the saved settings", () => {
    expect(isOrganizationFormDirty(SAVED, { ...SAVED })).toBe(false);
  });

  it("detects changes to any field", () => {
    expect(isOrganizationFormDirty(SAVED, { ...SAVED, name: "New" })).toBe(
      true,
    );
    expect(
      isOrganizationFormDirty(SAVED, { ...SAVED, supportEmail: "a@b.c" }),
    ).toBe(true);
    expect(
      isOrganizationFormDirty(SAVED, { ...SAVED, defaultCountry: "US" }),
    ).toBe(true);
    expect(
      isOrganizationFormDirty(SAVED, { ...SAVED, defaultLocale: "es" }),
    ).toBe(true);
    expect(
      isOrganizationFormDirty(SAVED, {
        ...SAVED,
        bookingHeadline: "New headline",
      }),
    ).toBe(true);
    expect(
      isOrganizationFormDirty(SAVED, {
        ...SAVED,
        bookingDescription: "New supporting copy",
      }),
    ).toBe(true);
    expect(
      isOrganizationFormDirty(SAVED, { ...SAVED, learningEnabled: false }),
    ).toBe(true);
  });
});
