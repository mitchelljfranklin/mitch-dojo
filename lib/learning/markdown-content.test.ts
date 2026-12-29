import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarkdownContent } from "@/components/learning/markdown-content";

function render(markdown: string): string {
  return renderToStaticMarkup(createElement(MarkdownContent, { markdown }));
}

const VIDEO_ID = "dQw4w9WgXcQ";

describe("MarkdownContent", () => {
  it("renders the HTML image markup MDXEditor stores", () => {
    const html = render(
      `<img src="/api/learning/assets/abc123" alt="Technique" width="64" height="48">`,
    );

    expect(html).toContain('src="/api/learning/assets/abc123"');
    expect(html).toContain('alt="Technique"');
    expect(html).toContain('width="64"');
    expect(html).toContain('height="48"');
    expect(html).not.toContain("&lt;img");
  });

  it("drops external image sources", () => {
    const html = render(
      `<img src="https://tracker.example/pixel.png" alt="x">`,
    );

    expect(html).not.toContain("tracker.example");
  });

  it("strips scripts and event handlers from raw HTML", () => {
    const html = render(
      `<script>alert(1)</script><img src="/api/learning/assets/a" onerror="alert(2)">`,
    );

    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
  });

  it("embeds standalone YouTube links, including several in one page", () => {
    const html = render(
      [
        "Intro",
        "",
        `https://youtu.be/${VIDEO_ID}`,
        "",
        "More",
        "",
        `https://www.youtube.com/watch?v=${VIDEO_ID}`,
      ].join("\n"),
    );

    expect(html.match(/youtube-nocookie\.com\/embed\//g)).toHaveLength(2);
  });

  it("keeps callouts after sanitizing raw HTML", () => {
    const html = render(":::tip\nRemember to bow.\n:::");

    expect(html).toContain('data-callout="tip"');
    expect(html).toContain("Remember to bow.");
  });

  it("centers a :::center block", () => {
    const html = render(
      ':::center\nWelcome to the dojo\n\n<img src="/api/learning/assets/abc" width="10" height="20" alt="Crest">\n:::',
    );

    expect(html).toContain("learning-center");
    expect(html).toContain("Welcome to the dojo");
    expect(html).toContain('src="/api/learning/assets/abc"');
  });

  it("renders MDXEditor highlight marks without showing the markers", () => {
    const html = render("This is ==important== for grading.");

    expect(html).toContain("<mark");
    expect(html).toContain("important");
    expect(html).not.toContain("==important==");
  });

  it("keeps highlight syntax literal inside code and renders nested formats", () => {
    const code = render("`==not a mark==`");
    expect(code).toContain("==not a mark==");
    expect(code).not.toContain("<mark");

    const nested = render("==**graded**==");
    expect(nested).toContain("<mark");
    expect(nested).toContain("<strong>graded</strong>");
  });

  it("renders underline markup from the editor", () => {
    const html = render("This is <u>underlined</u>.");

    expect(html).toContain("<u>underlined</u>");
  });

  it("renders a validated inline colour directive", () => {
    const html = render(
      "Focus on your :color[hikite]{#c81e1e} on every punch.",
    );

    expect(html).toContain("color:#c81e1e");
    expect(html).toContain("hikite");
  });

  it("keeps bold formatting inside a coloured span", () => {
    const html = render(':color[**hikite**]{color="#c81e1e"}');

    expect(html).toContain("color:#c81e1e");
    expect(html).toContain("<strong>hikite</strong>");
  });

  it("drops an invalid colour value instead of emitting CSS", () => {
    const html = render(':color[text]{color="red; background:url(evil)"}');

    expect(html).toContain("text");
    expect(html).not.toContain("background");
  });

  it("adds deterministic unique ids to h2/h3 headings for the table of contents", () => {
    const html = render(
      "## **Core** stances\n\n### Balance :color[drills]{#c81e1e}\n\n## Core stances",
    );
    expect(html).toContain(
      '<h2 id="user-content-core-stances"><strong>Core</strong> stances</h2>',
    );
    expect(html).toContain(
      '<h3 id="user-content-balance-drills">Balance <span data-color="#c81e1e" style="color:#c81e1e">drills</span></h3>',
    );
    expect(html).toContain(
      '<h2 id="user-content-core-stances-2">Core stances</h2>',
    );
  });
});
