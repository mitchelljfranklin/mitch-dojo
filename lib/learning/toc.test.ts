import { describe, expect, it } from "vitest";

import {
  extractLearningHeadings,
  learningHeadingAnchorId,
  shouldShowLearningToc,
} from "./toc";

describe("learning table of contents", () => {
  it("extracts h2/h3 headings, strips inline markup and ignores code fences", () => {
    const markdown = [
      "# Page title",
      "## **Core** stances",
      "Body text",
      "### Balance :color[drills]{#c81e1e}",
      "```md",
      "## Not a heading",
      "```",
      "## Core stances",
      "<h3>HTML heading</h3>",
    ].join("\n");
    const headings = extractLearningHeadings(markdown);
    expect(headings).toEqual([
      { id: "core-stances", level: 2, text: "Core stances" },
      { id: "balance-drills", level: 3, text: "Balance drills" },
      { id: "core-stances-2", level: 2, text: "Core stances" },
    ]);
    expect(learningHeadingAnchorId("core-stances")).toBe(
      "user-content-core-stances",
    );
  });

  it("matches Markdown heading forms with literal underscores, entities and setext/blockquote headings", () => {
    const markdown = [
      "## foo_bar",
      "## `foo_bar`",
      "## Tips &amp; Tricks",
      "Setext heading",
      "---",
      "> ## Quoted heading",
      "    ## indented code",
      "## ==highlighted==",
      "## ![Crest](/api/learning/assets/abc)",
    ].join("\n");
    expect(extractLearningHeadings(markdown)).toEqual([
      { id: "foo-bar", level: 2, text: "foo_bar" },
      { id: "foo-bar-2", level: 2, text: "foo_bar" },
      { id: "tips-tricks", level: 2, text: "Tips & Tricks" },
      { id: "setext-heading", level: 2, text: "Setext heading" },
      { id: "quoted-heading", level: 2, text: "Quoted heading" },
      { id: "highlighted", level: 2, text: "highlighted" },
      { id: "crest", level: 2, text: "Crest" },
    ]);
  });

  it("shows only for long articles with multiple headings", () => {
    const headings = extractLearningHeadings("## One\n### Two");
    expect(shouldShowLearningToc(headings, 2)).toBe(false);
    expect(shouldShowLearningToc(headings, 4)).toBe(true);
    expect(shouldShowLearningToc(headings.slice(0, 1), 10)).toBe(false);
  });
});
