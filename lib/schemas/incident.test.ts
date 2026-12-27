import { describe, expect, it } from "vitest";

import {
  combineIncidentOccurredAt,
  incidentCloseSchema,
  incidentFormSchema,
  incidentHasTime,
  incidentTimeInputValue,
  parseIncidentSeverity,
  parseIncidentStatusFilter,
} from "./incident";

const BASE = {
  title: "Ankle sprain",
  occurredAt: "2026-09-01",
  description: "Landed awkwardly during sparring.",
};

describe("incidentFormSchema", () => {
  it("defaults severity and the optional fields", () => {
    const parsed = incidentFormSchema.parse(BASE);
    expect(parsed.severity).toBe("MINOR");
    expect(parsed.studentId).toBeNull();
    expect(parsed.locationId).toBeNull();
    expect(parsed.injuryDescription).toBeNull();
    expect(parsed.medicalAttentionRequired).toBe(false);
  });

  it("requires a title and description", () => {
    expect(incidentFormSchema.safeParse({ ...BASE, title: "  " }).success).toBe(
      false,
    );
    expect(
      incidentFormSchema.safeParse({ ...BASE, description: "" }).success,
    ).toBe(false);
  });

  it("rejects an impossible date", () => {
    expect(
      incidentFormSchema.safeParse({ ...BASE, occurredAt: "2026-02-31" })
        .success,
    ).toBe(false);
  });

  it("accepts a full report", () => {
    const parsed = incidentFormSchema.parse({
      ...BASE,
      severity: "SERIOUS",
      studentId: "stu_1",
      locationId: "loc_1",
      injuryDescription: "Swollen ankle",
      treatmentGiven: "Ice and elevation",
      medicalAttentionRequired: true,
      actionsTaken: "Called guardian",
    });
    expect(parsed.severity).toBe("SERIOUS");
    expect(parsed.studentId).toBe("stu_1");
    expect(parsed.medicalAttentionRequired).toBe(true);
  });

  it("accepts an optional time and rejects malformed times", () => {
    expect(
      incidentFormSchema.parse({ ...BASE, occurredTime: "19:42" }).occurredTime,
    ).toBe("19:42");
    expect(
      incidentFormSchema.safeParse({ ...BASE, occurredTime: "25:00" }).success,
    ).toBe(false);
    expect(incidentFormSchema.parse(BASE).occurredTime).toBe("");
  });
});

describe("incidentCloseSchema", () => {
  it("requires a non-blank closing note", () => {
    expect(incidentCloseSchema.safeParse({ closingNote: "  " }).success).toBe(
      false,
    );
    expect(
      incidentCloseSchema.safeParse({ closingNote: "Follow-up complete" })
        .success,
    ).toBe(true);
  });
});

describe("incident occurrence helpers", () => {
  it("combines date and optional time using the UTC wall-clock convention", () => {
    const dateOnly = combineIncidentOccurredAt("2026-12-22", "");
    expect(dateOnly.toISOString()).toBe("2026-12-22T00:00:00.000Z");
    expect(incidentHasTime(dateOnly)).toBe(false);
    expect(incidentTimeInputValue(dateOnly)).toBe("");

    const withTime = combineIncidentOccurredAt("2026-12-22", "19:42");
    expect(withTime.toISOString()).toBe("2026-12-22T19:42:00.000Z");
    expect(incidentHasTime(withTime)).toBe(true);
    expect(incidentTimeInputValue(withTime)).toBe("19:42");

    expect(combineIncidentOccurredAt("2026-12-22", "bad").toISOString()).toBe(
      "2026-12-22T00:00:00.000Z",
    );
  });

  it("parses status and severity filters safely", () => {
    expect(parseIncidentStatusFilter("OPEN")).toBe("OPEN");
    expect(parseIncidentStatusFilter("bogus")).toBeUndefined();
    expect(parseIncidentSeverity("SERIOUS")).toBe("SERIOUS");
    expect(parseIncidentSeverity("__all__")).toBeUndefined();
  });
});
