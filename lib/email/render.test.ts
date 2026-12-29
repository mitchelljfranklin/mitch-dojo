import { describe, expect, it } from "vitest";

import { DynamicEmail } from "@/emails/dynamic";

import { renderEmail } from "./render";

describe("renderEmail", () => {
  it("wraps the rendered React email in the XHTML document doctype", async () => {
    const html = await renderEmail(
      DynamicEmail({
        heading: "Hello",
        body: "Line one\nLine two",
        footer: "Footer",
      }),
    );

    expect(html.startsWith("<!DOCTYPE html PUBLIC")).toBe(true);
    expect(html).toContain("<h2>Hello</h2>");
    expect(html).toContain("Line one");
    expect(html).toContain("Line two");
    expect(html).toContain("Footer");
  });

  it("renders markdown HTML bodies and both logo variants", async () => {
    const darkHtml = await renderEmail(
      DynamicEmail({
        heading: "Update",
        body: "Fallback",
        htmlBody: "<p>Rich <strong>body</strong></p>",
        footer: "Footer",
        logoUrl: "https://dojo.example.test/api/brand/logo?v=light",
        logoAlt: "Dojo logo",
        logoVariant: "dark",
      }),
    );

    expect(darkHtml).toContain("<p>Rich <strong>body</strong></p>");
    expect(darkHtml).toContain(
      "https://dojo.example.test/api/brand/logo?v=light",
    );
    expect(darkHtml).toContain('alt="Dojo logo"');
    expect(darkHtml).toContain("background-color:#18181b");

    const primaryHtml = await renderEmail(
      DynamicEmail({
        heading: "Primary logo",
        body: "Body",
        footer: "Footer",
        logoUrl: "https://dojo.example.test/api/brand/logo?v=primary",
        logoAlt: "Primary logo",
      }),
    );

    expect(primaryHtml).toContain(
      "https://dojo.example.test/api/brand/logo?v=primary",
    );
    expect(primaryHtml).toContain("max-height:64px");
    expect(primaryHtml).not.toContain("background-color:#18181b");
  });

  it("escapes text fields in the rendered email", async () => {
    const html = await renderEmail(
      DynamicEmail({
        heading: '<script>alert("x")</script>',
        body: "Tom & Jerry <b>bold</b>\nSecond <line>",
        footer: "Footer <i>&</i>",
        logoUrl: "https://dojo.example.test/api/brand/logo?v=primary",
        logoAlt: "Dojo <logo>",
      }),
    );

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(");
    expect(html).toContain("Tom &amp; Jerry &lt;b&gt;bold&lt;/b&gt;");
    expect(html).toContain("Second &lt;line&gt;");
    expect(html).toContain("Footer &lt;i&gt;&amp;&lt;/i&gt;");
    expect(html).toContain('alt="Dojo &lt;logo&gt;"');
  });
});
