import { describe, expect, it } from "vitest";

import { searchLearningContent, type SearchableLearningPage } from "./search";

const PAGES: SearchableLearningPage[] = [
  {
    id: "p1",
    title: "White Belt",
    summary: "Core stances and blocks.",
    slug: "white-belt",
    isHome: true,
    bodyMarkdown: "## Core stances\nPractice **zenkutsu dachi** daily.",
  },
  {
    id: "p2",
    title: "Jujitsu Basics",
    summary: "Breakfalls and guard.",
    slug: "jujitsu-basics",
    isHome: false,
    bodyMarkdown: "Learn :color[ukemi]{#c81e1e} safely on the mats.",
  },
];

describe("searchLearningContent", () => {
  it("matches title, summary and body text and reports excerpts", () => {
    const titleMatch = searchLearningContent(PAGES, "white");
    expect(titleMatch.map((result) => result.id)).toEqual(["p1"]);
    expect(titleMatch[0]?.isHome).toBe(true);

    const summaryMatch = searchLearningContent(PAGES, "breakfalls");
    expect(summaryMatch.map((result) => result.id)).toEqual(["p2"]);
    expect(summaryMatch[0]?.excerpt).toContain("Breakfalls");

    const bodyMatch = searchLearningContent(PAGES, "ukemi");
    expect(bodyMatch.map((result) => result.id)).toEqual(["p2"]);
    expect(bodyMatch[0]?.excerpt).toContain("ukemi");

    const markdownMatch = searchLearningContent(PAGES, "zenkutsu");
    expect(markdownMatch.map((result) => result.id)).toEqual(["p1"]);
  });

  it("normalizes punctuation, accents and ignores directive/code syntax", () => {
    const pages: SearchableLearningPage[] = [
      {
        id: "p3",
        title: "Café Basics",
        summary: "White-belt guard.",
        slug: "cafe-basics",
        isHome: false,
        bodyMarkdown:
          ":::note\nThis callout body has ==focus==.\n:::\n\n~~~\nsecret fence token\n~~~",
      },
    ];
    expect(searchLearningContent(pages, "white-belt").map((r) => r.id)).toEqual(
      ["p3"],
    );
    expect(searchLearningContent(pages, "guard.").map((r) => r.id)).toEqual([
      "p3",
    ]);
    expect(searchLearningContent(pages, "cafe").map((r) => r.id)).toEqual([
      "p3",
    ]);
    expect(searchLearningContent(pages, "focus").map((r) => r.id)).toEqual([
      "p3",
    ]);
    expect(searchLearningContent(pages, "note")).toEqual([]);
    expect(searchLearningContent(pages, "secret")).toEqual([]);
  });

  it("returns nothing for an empty query or no matches", () => {
    expect(searchLearningContent(PAGES, " ")).toEqual([]);
    expect(searchLearningContent(PAGES, "missing")).toEqual([]);
  });

  it("matches case-insensitively and exposes home/slug metadata", () => {
    const result = searchLearningContent(PAGES, "JUJITSU")[0];
    expect(result).toMatchObject({
      id: "p2",
      title: "Jujitsu Basics",
      slug: "jujitsu-basics",
      isHome: false,
    });
  });
});
