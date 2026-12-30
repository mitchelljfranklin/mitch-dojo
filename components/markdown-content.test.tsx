import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarkdownContent } from "@/components/markdown-content";
import { MarkdownContent as LearningMarkdownContent } from "@/components/learning/markdown-content";

describe("MarkdownContent link renderers", () => {
  it("renders external links without leaking the markdown node prop", () => {
    const html = renderToStaticMarkup(
      <MarkdownContent markdown="[Example](https://example.com)" />,
    );

    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).not.toContain("node=");
    expect(html).not.toContain("[object Object]");
  });

  it("renders learning links without leaking the markdown node prop", () => {
    const html = renderToStaticMarkup(
      <LearningMarkdownContent markdown="[Guide](/learn/guide)" />,
    );

    expect(html).toContain('href="/learn/guide"');
    expect(html).not.toContain("node=");
    expect(html).not.toContain("[object Object]");
  });
});
