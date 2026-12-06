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
});
