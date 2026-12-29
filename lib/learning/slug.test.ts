import { describe, expect, it } from "vitest";

import { slugifyLearningTitle } from "./slug";

describe("slugifyLearningTitle", () => {
  it("lowercases and joins words with hyphens", () => {
    expect(slugifyLearningTitle("White Belt Curriculum")).toBe(
      "white-belt-curriculum",
    );
  });

  it("strips accents", () => {
    expect(slugifyLearningTitle("Café Dojo")).toBe("cafe-dojo");
  });

  it("collapses punctuation and trims separators", () => {
    expect(slugifyLearningTitle("  Karate: Kids!! ")).toBe("karate-kids");
  });

  it("falls back when a title has no latin characters", () => {
    expect(slugifyLearningTitle("空手")).toBe("page");
  });

  it("avoids system route segments", () => {
    expect(slugifyLearningTitle("Schedule")).toBe("schedule-page");
    expect(slugifyLearningTitle("Account")).toBe("account-page");
    expect(slugifyLearningTitle("Search")).toBe("search-page");
  });

  it("caps the slug at 80 characters without a trailing hyphen", () => {
    const slug = slugifyLearningTitle(`${"word ".repeat(40)}end`);

    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});
