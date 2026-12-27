import { describe, expect, it } from "vitest";

import { estimateReadMinutes } from "./read-time";

describe("estimateReadMinutes", () => {
  it("returns at least one minute for short content", () => {
    expect(estimateReadMinutes("")).toBe(1);
    expect(estimateReadMinutes("Breathe. Bow.")).toBe(1);
  });

  it("counts words at roughly 200 per minute", () => {
    const fourHundredWords = Array.from({ length: 400 }, () => "kata").join(
      " ",
    );
    expect(estimateReadMinutes(fourHundredWords)).toBe(2);
  });

  it("ignores code fences and link targets", () => {
    const markdown = [
      "# Heading",
      "[Read this](https://example.com/a/b/c) and practise.",
      "```ts",
      "const many = 'words that should not count at all';",
      "```",
    ].join("\n");
    expect(estimateReadMinutes(markdown)).toBe(1);
  });

  it("does not count a long code block toward reading time", () => {
    const codeWords = Array.from({ length: 250 }, () => "identifier").join(" ");
    const markdown = [
      "Read the introduction carefully.",
      "```ts",
      codeWords,
      "```",
    ].join("\n");
    expect(estimateReadMinutes(markdown)).toBe(1);
  });
});
