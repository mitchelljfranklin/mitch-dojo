import { describe, expect, it } from "vitest";

import {
  studentSchema,
  studentImportSchema,
  studentCsvRowSchema,
  STUDENT_STATUSES,
  STUDENT_SEGMENTS,
  STUDENT_DETAIL_TABS,
  parseStudentStatus,
  parseStudentSegment,
  parseStudentDetailTab,
  applyMedicalPermission,
  findRemovedDisciplinesWithHistory,
  type StudentInput,
} from "@/lib/schemas/student";
import { locationSchema } from "@/lib/schemas/location";

describe("parseStudentStatus", () => {
  it("keeps a valid status code", () => {
    expect(parseStudentStatus("ACTIVE")).toBe("ACTIVE");
  });

  it("drops the select's display sentinel", () => {
    expect(parseStudentStatus("__all__")).toBeUndefined();
  });

  it("drops unknown values, empty strings and missing params", () => {
    expect(parseStudentStatus("active")).toBeUndefined();
    expect(parseStudentStatus("nonsense")).toBeUndefined();
    expect(parseStudentStatus("")).toBeUndefined();
    expect(parseStudentStatus(undefined)).toBeUndefined();
  });
});

describe("parseStudentSegment", () => {
  it("accepts every supported segment", () => {
    for (const segment of STUDENT_SEGMENTS) {
      expect(parseStudentSegment(segment)).toBe(segment);
    }
  });

  it("falls back to all for unknown, empty and missing params", () => {
    expect(parseStudentSegment("bogus")).toBe("all");
    expect(parseStudentSegment("__all__")).toBe("all");
    expect(parseStudentSegment("")).toBe("all");
    expect(parseStudentSegment(undefined)).toBe("all");
  });
});

describe("parseStudentDetailTab", () => {
  it("accepts every supported tab", () => {
    for (const tab of STUDENT_DETAIL_TABS) {
      expect(parseStudentDetailTab(tab)).toBe(tab);
    }
  });

  it("falls back to overview for unknown, empty and missing values", () => {
    expect(parseStudentDetailTab("bogus")).toBe("overview");
    expect(parseStudentDetailTab("")).toBe("overview");
    expect(parseStudentDetailTab(undefined)).toBe("overview");
  });
});

describe("studentImportSchema", () => {
  it("accepts a CSV row with no discipline links", () => {
    const result = studentImportSchema.safeParse({
      firstName: "Aiko",
      lastName: "Tanaka",
      locationIds: ["loc-1"],
      primaryLocationId: "loc-1",
      disciplineIds: [],
    });
    expect(result.success).toBe(true);
  });

  it("still requires the primary location to be assigned", () => {
    const result = studentImportSchema.safeParse({
      firstName: "Aiko",
      lastName: "Tanaka",
      locationIds: ["loc-1"],
      primaryLocationId: "loc-2",
      disciplineIds: [],
    });
    expect(result.success).toBe(false);
  });
});

describe("studentSchema", () => {
  const baseInput = {
    firstName: "Aiko",
    lastName: "Tanaka",
    email: "",
    phone: "",
    dateOfBirth: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    guardianName: "",
    guardianEmail: "",
    guardianPhone: "",
    status: "TRIAL",
    notes: "",
  };

  it("requires at least one location", () => {
    const result = studentSchema.safeParse({
      ...baseInput,
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: ["disc-1"],
    });
    expect(result.success).toBe(false);
  });

  it("requires at least one discipline", () => {
    const result = studentSchema.safeParse({
      ...baseInput,
      locationIds: ["loc-1"],
      primaryLocationId: "loc-1",
      disciplineIds: [],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain("discipline");
    }
  });

  it("stores a valid country code and nulls an invalid one", () => {
    const valid = studentSchema.safeParse({
      ...baseInput,
      locationIds: ["loc-1"],
      primaryLocationId: "loc-1",
      disciplineIds: ["disc-1"],
      country: "au",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.country).toBe("AU");
    }

    const invalid = studentSchema.safeParse({
      ...baseInput,
      locationIds: ["loc-1"],
      primaryLocationId: "loc-1",
      disciplineIds: ["disc-1"],
      country: "Atlantis",
    });
    expect(invalid.success).toBe(true);
    if (invalid.success) {
      expect(invalid.data.country).toBeNull();
    }
  });

  it("rejects a primary location outside the assigned set", () => {
    const result = studentSchema.safeParse({
      ...baseInput,
      locationIds: ["loc-1"],
      disciplineIds: ["disc-1"],
      primaryLocationId: "loc-2",
    });
    expect(result.success).toBe(false);
  });

  it("accepts a valid input and normalises empty strings to null", () => {
    const result = studentSchema.safeParse({
      ...baseInput,
      email: "",
      phone: " ",
      locationIds: ["loc-1", "loc-2"],
      disciplineIds: ["disc-1", "disc-2"],
      primaryLocationId: "loc-1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBeNull();
      expect(result.data.phone).toBeNull();
      expect(result.data.status).toBe("TRIAL");
    }
  });

  it("parses a valid date of birth and rejects rolled, ambiguous or non-ISO dates", () => {
    const valid = studentSchema.safeParse({
      ...baseInput,
      dateOfBirth: "2012-05-14",
      locationIds: ["loc-1"],
      disciplineIds: ["disc-1"],
      primaryLocationId: "loc-1",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.dateOfBirth?.toISOString()).toBe(
        "2012-05-14T00:00:00.000Z",
      );
    }

    for (const dateOfBirth of [
      "not-a-date",
      "2012-02-31",
      "05/14/2012",
      "2012-05-14T23:00:00-05:00",
    ]) {
      const invalid = studentSchema.safeParse({
        ...baseInput,
        dateOfBirth,
        locationIds: ["loc-1"],
        disciplineIds: ["disc-1"],
        primaryLocationId: "loc-1",
      });
      expect(invalid.success).toBe(false);
      if (!invalid.success) {
        expect(invalid.error.issues[0]?.path).toEqual(["dateOfBirth"]);
      }
    }
  });
});

describe("studentCsvRowSchema", () => {
  it("defaults status to TRIAL when missing", () => {
    const result = studentCsvRowSchema.safeParse({
      firstName: "Mei",
      lastName: "Watanabe",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe("TRIAL");
    }
  });

  it("uppercases a valid status", () => {
    const result = studentCsvRowSchema.safeParse({
      firstName: "Kenji",
      lastName: "Sato",
      status: "active",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.status).toBe("ACTIVE");
    }
  });

  it("rejects invalid emails and lowercases valid ones", () => {
    const good = studentCsvRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "A@Example.Test",
    });
    expect(good.success).toBe(true);
    if (good.success) {
      expect(good.data.email).toBe("a@example.test");
    }

    const bad = studentCsvRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      email: "not-an-email",
    });
    expect(bad.success).toBe(false);

    const badGuardian = studentCsvRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      guardianEmail: "not-an-email",
    });
    expect(badGuardian.success).toBe(false);
  });

  it("rejects invalid CSV date-of-birth values instead of rolling them", () => {
    for (const dateOfBirth of [
      "2010-02-30",
      "14/05/2010",
      "2010-05-14T23:00:00-05:00",
    ]) {
      const result = studentCsvRowSchema.safeParse({
        firstName: "A",
        lastName: "B",
        dateOfBirth,
      });
      expect(result.success).toBe(false);
    }

    const good = studentCsvRowSchema.safeParse({
      firstName: "A",
      lastName: "B",
      dateOfBirth: "2010-05-14",
    });
    expect(good.success).toBe(true);
  });

  it("covers every status label", () => {
    expect(STUDENT_STATUSES).toHaveLength(4);
  });
});

describe("locationSchema", () => {
  it("requires a name", () => {
    const result = locationSchema.safeParse({
      name: "  ",
      email: "",
      sortOrder: "0",
    });
    expect(result.success).toBe(false);
  });

  it("normalises empty contact fields to null", () => {
    const result = locationSchema.safeParse({
      name: "Main Dojo",
      address: "",
      phone: "",
      email: "",
      sortOrder: "3",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.address).toBeNull();
      expect(result.data.email).toBeNull();
      expect(result.data.sortOrder).toBe(3);
      expect(result.data.isActive).toBe(true);
    }
  });
});

describe("applyMedicalPermission", () => {
  function studentInput(): StudentInput {
    return {
      firstName: "Aiko",
      lastName: "Tanaka",
      email: null,
      phone: null,
      dateOfBirth: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      guardianName: null,
      guardianEmail: null,
      guardianPhone: null,
      guardianRelationship: null,
      medicalMedications: "inhaler",
      medicalConditions: "asthma",
      medicalInjuries: "left ankle",
      addressLine: null,
      city: null,
      state: null,
      postcode: null,
      country: null,
      status: "TRIAL",
      notes: null,
      locationIds: ["loc-1"],
      primaryLocationId: "loc-1",
      disciplineIds: ["disc-1"],
    } as StudentInput;
  }

  it("keeps submitted PHI when the editor has students:medical", () => {
    const data = applyMedicalPermission(studentInput(), null, true);
    expect(data.medicalMedications).toBe("inhaler");
    expect(data.medicalConditions).toBe("asthma");
  });

  it("preserves stored PHI when the editor lacks students:medical", () => {
    const data = applyMedicalPermission(
      { ...studentInput(), medicalMedications: null },
      {
        medicalMedications: "stored med",
        medicalConditions: "stored condition",
        medicalInjuries: "stored injury",
      },
      false,
    );
    expect(data.medicalMedications).toBe("stored med");
    expect(data.medicalConditions).toBe("stored condition");
    expect(data.medicalInjuries).toBe("stored injury");
  });

  it("strips crafted PHI on create without students:medical", () => {
    const data = applyMedicalPermission(studentInput(), null, false);
    expect(data.medicalMedications).toBeNull();
    expect(data.medicalConditions).toBeNull();
    expect(data.medicalInjuries).toBeNull();
  });
});

describe("studentSchema email normalisation", () => {
  it("lowercases the student email", () => {
    const result = studentSchema.safeParse({
      firstName: "Aiko",
      lastName: "Tanaka",
      email: "  Aiko.Tanaka@Example.COM ",
      phone: "",
      dateOfBirth: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      guardianName: "",
      guardianEmail: "",
      guardianPhone: "",
      status: "TRIAL",
      notes: "",
      locationIds: ["loc-1"],
      primaryLocationId: "loc-1",
      disciplineIds: ["disc-1"],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("aiko.tanaka@example.com");
    }
  });
});

describe("findRemovedDisciplinesWithHistory", () => {
  it("flags only removed disciplines that carry belt history", () => {
    expect(
      findRemovedDisciplinesWithHistory(
        ["karate", "jujitsu", "iai"],
        ["karate"],
        ["jujitsu", "kendo"],
      ),
    ).toEqual(["jujitsu"]);
  });

  it("returns empty when kept disciplines retain their history", () => {
    expect(
      findRemovedDisciplinesWithHistory(
        ["karate", "jujitsu"],
        ["karate", "jujitsu"],
        ["karate"],
      ),
    ).toEqual([]);
  });
});
