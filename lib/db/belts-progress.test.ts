import { describe, expect, it } from "vitest";

import { computeStudentProgress } from "./belts";

const ladder = [
  {
    id: "white",
    name: "White",
    colorHex: "#fff",
    order: 0,
    requiredTrainings: 0,
  },
  {
    id: "green",
    name: "Green",
    colorHex: "#228B22",
    order: 1,
    requiredTrainings: 100,
  },
  {
    id: "blue",
    name: "Blue",
    colorHex: "#0057B8",
    order: 2,
    requiredTrainings: 150,
  },
];

describe("computeStudentProgress", () => {
  it("moves to the next ladder rung and counts prior credit plus attendance", () => {
    const progress = computeStudentProgress({
      ladder,
      currentBeltEntryId: "green",
      currentBeltName: "Green",
      currentBeltColor: "#228B22",
      trainingsCredit: 10,
      attendanceCount: 120,
    });
    expect(progress).toEqual({
      currentBeltName: "Green",
      currentBeltColor: "#228B22",
      trainingsTotal: 130,
      nextBeltName: "Blue",
      nextBeltColor: "#0057B8",
      requiredTrainings: 150,
      isEligible: false,
    });
  });

  it("marks a student eligible once the requirement is met", () => {
    const progress = computeStudentProgress({
      ladder,
      currentBeltEntryId: "green",
      currentBeltName: "Green",
      currentBeltColor: "#228B22",
      trainingsCredit: 0,
      attendanceCount: 150,
    });
    expect(progress.isEligible).toBe(true);
  });

  it("targets the first rung before any award and stops at the top rung", () => {
    const unranked = computeStudentProgress({
      ladder,
      currentBeltEntryId: null,
      currentBeltName: null,
      currentBeltColor: null,
      trainingsCredit: 0,
      attendanceCount: 0,
    });
    expect(unranked.nextBeltName).toBe("White");

    const top = computeStudentProgress({
      ladder,
      currentBeltEntryId: "blue",
      currentBeltName: "Blue",
      currentBeltColor: "#0057B8",
      trainingsCredit: 0,
      attendanceCount: 400,
    });
    expect(top.nextBeltName).toBeNull();
    expect(top.requiredTrainings).toBeNull();
    expect(top.isEligible).toBe(false);
  });
});
