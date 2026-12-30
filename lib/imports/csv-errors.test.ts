import { describe, expect, it } from "vitest";

import {
  attendanceImportIssueKey,
  beltHistoryImportIssueKey,
  studentImportIssueKey,
} from "@/lib/imports/csv-errors";

describe("attendanceImportIssueKey", () => {
  it("maps missing and invalid dates", () => {
    expect(
      attendanceImportIssueKey({ path: ["date"], code: "too_small" }),
    ).toBe("dateRequired");
    expect(attendanceImportIssueKey({ path: ["date"], code: "custom" })).toBe(
      "dateInvalid",
    );
  });

  it("maps over-long course values to the generic error", () => {
    expect(
      attendanceImportIssueKey({ path: ["course"], code: "too_big" }),
    ).toBe("invalidValue");
  });

  it("maps course and unknown fields", () => {
    expect(
      attendanceImportIssueKey({ path: ["course"], code: "too_small" }),
    ).toBe("courseRequired");
    expect(attendanceImportIssueKey(undefined)).toBe("invalidValue");
  });
});

describe("beltHistoryImportIssueKey", () => {
  it("maps over-long belt values to the generic error", () => {
    expect(beltHistoryImportIssueKey({ path: ["belt"], code: "too_big" })).toBe(
      "invalidValue",
    );
  });

  it("maps belt and award date failures", () => {
    expect(
      beltHistoryImportIssueKey({ path: ["belt"], code: "too_small" }),
    ).toBe("beltRequired");
    expect(
      beltHistoryImportIssueKey({ path: ["awardedAt"], code: "too_small" }),
    ).toBe("dateRequired");
    expect(
      beltHistoryImportIssueKey({ path: ["awardedAt"], code: "custom" }),
    ).toBe("dateInvalid");
    expect(beltHistoryImportIssueKey({ path: ["notes"] })).toBe("invalidValue");
  });
});

describe("studentImportIssueKey", () => {
  it("maps required name fields", () => {
    expect(
      studentImportIssueKey({ path: ["firstName"], code: "too_small" }),
    ).toBe("firstNameRequired");
    expect(
      studentImportIssueKey({ path: ["lastName"], code: "too_small" }),
    ).toBe("lastNameRequired");
  });

  it("maps email, location and primary-location failures", () => {
    expect(studentImportIssueKey({ path: ["email"], code: "custom" })).toBe(
      "emailInvalid",
    );
    expect(
      studentImportIssueKey({ path: ["guardianEmail"], code: "custom" }),
    ).toBe("emailInvalid");
    expect(
      studentImportIssueKey({ path: ["dateOfBirth"], code: "custom" }),
    ).toBe("dateInvalid");
    expect(
      studentImportIssueKey({ path: ["locationIds"], code: "too_small" }),
    ).toBe("locationRequired");
    expect(
      studentImportIssueKey({
        path: ["primaryLocationId"],
        code: "too_small",
      }),
    ).toBe("primaryRequired");
    expect(
      studentImportIssueKey({
        path: ["primaryLocationId"],
        code: "custom",
      }),
    ).toBe("primaryMismatch");
  });

  it("maps discipline and unknown failures", () => {
    expect(
      studentImportIssueKey({ path: ["disciplineIds"], code: "too_small" }),
    ).toBe("disciplineRequired");
    expect(studentImportIssueKey(undefined)).toBe("invalid");
  });

  it("maps over-long values to generic or email errors", () => {
    expect(studentImportIssueKey({ path: ["notes"], code: "too_big" })).toBe(
      "invalidValue",
    );
    expect(studentImportIssueKey({ path: ["email"], code: "too_big" })).toBe(
      "emailInvalid",
    );
    expect(
      studentImportIssueKey({ path: ["guardianEmail"], code: "too_big" }),
    ).toBe("emailInvalid");
  });
});
