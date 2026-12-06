import { describe, expect, it } from "vitest";

import { parseAgreementMarkdown, shapeAgreementPdf } from "./agreement";

describe("parseAgreementMarkdown", () => {
  it("parses headings, paragraphs, and inline formatting", () => {
    const blocks = parseAgreementMarkdown(
      "# Rules\nBe **kind** and *calm*, with ~~care~~ and `code`.",
    );

    expect(blocks[0]).toEqual({
      type: "heading",
      depth: 1,
      content: [{ text: "Rules" }],
    });
    expect(blocks[1]).toEqual({
      type: "paragraph",
      content: [
        { text: "Be " },
        { text: "kind", bold: true },
        { text: " and " },
        { text: "calm", italic: true },
        { text: ", with " },
        { text: "care", strike: true },
        { text: " and " },
        { text: "code", code: true },
        { text: "." },
      ],
    });
  });

  it("keeps link targets and decodes entities", () => {
    const blocks = parseAgreementMarkdown(
      "Read [the policy](https://example.com?a=1&amp;b=2).",
    );

    expect(blocks[0]).toEqual({
      type: "paragraph",
      content: [
        { text: "Read " },
        {
          text: "the policy",
          href: "https://example.com?a=1&b=2",
        },
        { text: "." },
      ],
    });
  });

  it("parses ordered, nested, and task lists", () => {
    const blocks = parseAgreementMarkdown(
      "3. three\n4. four\n   - nested\n\n- [x] done\n- [ ] todo",
    );

    expect(blocks[0]).toEqual({
      type: "list",
      ordered: true,
      start: 3,
      items: [
        { content: [{ text: "three" }], depth: 0, marker: "3." },
        { content: [{ text: "four" }], depth: 0, marker: "4." },
        { content: [{ text: "nested" }], depth: 1, marker: "•" },
      ],
    });
    expect(blocks[1]).toEqual({
      type: "list",
      ordered: false,
      start: 1,
      items: [
        {
          content: [{ text: "☑ " }, { text: "done" }],
          depth: 0,
          marker: "",
        },
        {
          content: [{ text: "☐ " }, { text: "todo" }],
          depth: 0,
          marker: "",
        },
      ],
    });
  });

  it("keeps each nested list's own numbering and style", () => {
    const blocks = parseAgreementMarkdown(
      "- bullet\n\n  3. three\n  4. four\n\n- last",
    );

    expect(blocks[0]).toEqual({
      type: "list",
      ordered: false,
      start: 1,
      items: [
        { content: [{ text: "bullet" }], depth: 0, marker: "•" },
        { content: [{ text: "three" }], depth: 1, marker: "3." },
        { content: [{ text: "four" }], depth: 1, marker: "4." },
        { content: [{ text: "last" }], depth: 0, marker: "•" },
      ],
    });
  });

  it("parses quotes, code blocks, dividers, and tables", () => {
    const blocks = parseAgreementMarkdown(
      "> Stay safe.\n\n```\nkeep this\n```\n\n---\n\n| Item | Value |\n| --- | --- |\n| Belt | Blue |",
    );

    expect(blocks[0]).toEqual({
      type: "quote",
      content: [{ text: "Stay safe." }],
    });
    expect(blocks[1]).toEqual({ type: "code", text: "keep this" });
    expect(blocks[2]).toEqual({ type: "divider" });
    expect(blocks[3]).toEqual({
      type: "table",
      header: [[{ text: "Item" }], [{ text: "Value" }]],
      rows: [[[{ text: "Belt" }], [{ text: "Blue" }]]],
    });
  });

  it("drops unsafe link schemes but keeps their text", () => {
    const blocks = parseAgreementMarkdown("[click](javascript:alert(1))");

    expect(blocks[0]).toEqual({
      type: "paragraph",
      content: [{ text: "click" }],
    });
  });

  it("keeps list content inside a blockquote", () => {
    const blocks = parseAgreementMarkdown("> Before\n>\n> - one\n> - two");

    expect(blocks[0]).toEqual({
      type: "quote",
      content: [
        { text: "Before" },
        { text: "\n" },
        { text: "• " },
        { text: "one" },
        { text: "\n" },
        { text: "• " },
        { text: "two" },
      ],
    });
  });

  it("keeps raw HTML as readable text instead of dropping it", () => {
    const blocks = parseAgreementMarkdown("<strong>Raw</strong> text");

    expect(blocks[0]).toEqual({
      type: "paragraph",
      content: [
        { text: "<strong>" },
        { text: "Raw" },
        { text: "</strong>" },
        { text: " text" },
      ],
    });
  });

  it("shapes the document body into PDF data", () => {
    const data = shapeAgreementPdf({
      documentTitle: "Code of conduct",
      version: 2,
      bodyMarkdown: "# Rules\nBe kind.",
      studentName: "Sam Lee",
      orgName: "Northside Dojo",
    });

    expect(data.blocks).toHaveLength(2);
    expect(data.documentTitle).toBe("Code of conduct");
  });
});
