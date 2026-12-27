import { describe, expect, it } from "vitest";

import {
  portalAgreementSignSchema,
  portalContactSchema,
  portalPreferencesSchema,
} from "./portal";

describe("portalContactSchema", () => {
  it("normalises empty strings to null and lowercases emails", () => {
    const parsed = portalContactSchema.parse({
      email: "  Member@Example.COM ",
      phone: "",
      country: "au",
    });
    expect(parsed.email).toBe("member@example.com");
    expect(parsed.phone).toBeNull();
    expect(parsed.country).toBe("AU");
  });

  it("rejects an invalid email", () => {
    expect(
      portalContactSchema.safeParse({ email: "not-an-email" }).success,
    ).toBe(false);
  });

  it("drops an invalid country code to null", () => {
    const parsed = portalContactSchema.parse({ country: "ZZ" });
    expect(parsed.country).toBeNull();
  });
});

describe("portalAgreementSignSchema", () => {
  it("coerces the active version from form data and trims the name", () => {
    const parsed = portalAgreementSignSchema.parse({
      studentId: "student-1",
      documentId: "doc-1",
      signedByName: "  Portal Guardian ",
      activeVersion: "2",
    });
    expect(parsed).toEqual({
      studentId: "student-1",
      documentId: "doc-1",
      signedByName: "Portal Guardian",
      activeVersion: 2,
    });
  });

  it("rejects a missing name or a negative version", () => {
    expect(
      portalAgreementSignSchema.safeParse({
        studentId: "student-1",
        documentId: "doc-1",
        signedByName: "   ",
        activeVersion: "0",
      }).success,
    ).toBe(false);
    expect(
      portalAgreementSignSchema.safeParse({
        studentId: "student-1",
        documentId: "doc-1",
        signedByName: "Portal Guardian",
        activeVersion: "-1",
      }).success,
    ).toBe(false);
  });

  it("rejects a missing, empty or null active version instead of coercing to 0", () => {
    for (const activeVersion of [undefined, null, "", "   "]) {
      expect(
        portalAgreementSignSchema.safeParse({
          studentId: "student-1",
          documentId: "doc-1",
          signedByName: "Portal Guardian",
          activeVersion,
        }).success,
        `activeVersion=${String(activeVersion)}`,
      ).toBe(false);
    }
  });

  it("accepts version 0 explicitly", () => {
    const parsed = portalAgreementSignSchema.parse({
      studentId: "student-1",
      documentId: "doc-1",
      signedByName: "Portal Guardian",
      activeVersion: "0",
    });
    expect(parsed.activeVersion).toBe(0);
  });
});

describe("portalPreferencesSchema", () => {
  it("defaults to opted in", () => {
    expect(portalPreferencesSchema.parse({}).emailOptOut).toBe(false);
  });

  it("accepts the opt-out flag", () => {
    expect(
      portalPreferencesSchema.parse({ emailOptOut: true }).emailOptOut,
    ).toBe(true);
  });
});
