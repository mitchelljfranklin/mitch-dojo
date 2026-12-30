import { marked } from "marked";
import { describe, expect, it } from "vitest";

import {
  escapeEmailBodyTokenValue,
  resolveEmailBodyTokens,
  resolveEmailSubjectTokens,
} from "./token-escaping";

describe("email token escaping", () => {
  it("keeps subject tokens as plain text and strips CR/LF", () => {
    const subject = resolveEmailSubjectTokens("Welcome {{studentName}}", {
      studentName: "Tom & Jerry <b>\r\nBcc: evil@test",
    });

    expect(subject).toBe("Welcome Tom & Jerry <b> Bcc: evil@test");
    expect(subject).not.toContain("&amp;");
    expect(subject).not.toContain("&lt;");
    expect(subject).not.toMatch(/[\r\n]/);
  });

  it("preserves non-linebreak whitespace in subjects", () => {
    const subject = resolveEmailSubjectTokens(
      "  Hi   {{studentName}}\t!\r\nNext",
      { studentName: "Ada\r\nLovelace" },
    );
    expect(subject).toBe("  Hi   Ada Lovelace\t! Next");
  });

  it("escapes markdown and HTML in body token values", () => {
    const body = resolveEmailBodyTokens("Hi {{studentName}}", {
      studentName: "[click](https://evil.test) *bold* <script>&\n# heading",
    });

    expect(body).toContain("\\[click\\]");
    expect(body).toContain("\\*bold\\*");
    expect(body).toContain("&lt;script&gt;&amp;");
    expect(body).toContain("&#58;//evil");
    const html = marked.parse(body) as string;
    expect(html).not.toContain("<a href");
    expect(html).not.toContain("<strong>");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<h1>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("prevents setext headings from lone-line equals tokens", () => {
    const body = resolveEmailBodyTokens("Name:\n{{studentName}}", {
      studentName: "===",
    });
    expect(body).toContain("\\=\\=\\=");
    expect(marked.parse(body) as string).not.toContain("<h1>");
  });

  it("keeps trusted portal/reset URLs as live markdown links", () => {
    const reset = resolveEmailBodyTokens("Reset here: {{resetUrl}}", {
      resetUrl: "https://dojo.test/reset/abc?token=t_1-a&next=%2Fportal",
    });
    const resetHtml = marked.parse(reset) as string;
    expect(resetHtml).toContain("<a href=");
    expect(resetHtml).toContain("https://dojo.test/reset/abc?token=t_1-a");
    expect(resetHtml).toContain("next=%2Fportal");

    const portal = resolveEmailBodyTokens("Portal: {{portalUrl}}", {
      portalUrl: "https://dojo.test/portal/welcome?token=abc_def-123",
    });
    expect(marked.parse(portal) as string).toContain("<a href=");
  });

  it("leaves unknown and prototype tokens untouched", () => {
    expect(
      resolveEmailBodyTokens(
        "{{constructor}} {{__proto__}} {{toString}} {{unknown}}",
        {},
      ),
    ).toBe("{{constructor}} {{__proto__}} {{toString}} {{unknown}}");
    expect(
      resolveEmailSubjectTokens("{{unknown}}", { studentName: "Ada" }),
    ).toBe("{{unknown}}");
  });

  it("collapses newlines in direct body token values", () => {
    expect(escapeEmailBodyTokenValue("Line one\r\nLine two")).toBe(
      "Line one Line two",
    );
  });
});
