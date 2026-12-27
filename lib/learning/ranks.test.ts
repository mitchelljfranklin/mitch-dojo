import { describe, expect, it } from "vitest";

import { formatLearnerRanks } from "./ranks";

const labels = {
  entry: (discipline: string, belt: string) => `${discipline} · ${belt}`,
  entryNoBelt: (discipline: string) => `${discipline} · no rank yet`,
};

describe("formatLearnerRanks", () => {
  it("joins rank labels and handles missing belts", () => {
    expect(
      formatLearnerRanks(
        [
          { disciplineId: "1", disciplineName: "Karate", beltName: "Blue" },
          { disciplineId: "2", disciplineName: "Jujitsu", beltName: null },
        ],
        labels,
      ),
    ).toBe("Karate · Blue · Jujitsu · no rank yet");
  });

  it("returns null when there are no ranks", () => {
    expect(formatLearnerRanks([], labels)).toBeNull();
  });
});
