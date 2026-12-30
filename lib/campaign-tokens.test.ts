import { describe, expect, it } from "vitest";

import {
  renderCampaignTokensForEmail,
  replaceCampaignTokens,
  sanitizeCampaignSubject,
} from "./campaign-tokens";

const TOKENS = {
  studentName: "Noah Nguyen",
  appName: "Sakura Martial Arts",
  locationName: "Northside Dojo",
};

describe("replaceCampaignTokens", () => {
  it("substitutes known tokens and preserves unknown ones", () => {
    expect(
      replaceCampaignTokens(
        "Hi {{studentName}}, {{unknown}} at {{locationName}} — {{appName}}",
        TOKENS,
      ),
    ).toBe(
      "Hi Noah Nguyen, {{unknown}} at Northside Dojo — Sakura Martial Arts",
    );
  });

  it("treats prototype keys as unknown tokens", () => {
    expect(
      replaceCampaignTokens(
        "{{constructor}} {{__proto__}} {{toString}} {{hasOwnProperty}}",
        TOKENS,
      ),
    ).toBe("{{constructor}} {{__proto__}} {{toString}} {{hasOwnProperty}}");
  });
});

describe("renderCampaignTokensForEmail", () => {
  it("substitutes real tokens for each recipient", () => {
    expect(
      renderCampaignTokensForEmail(
        "Hi {{studentName}}, {{appName}} at {{locationName}}",
        TOKENS,
      ),
    ).toBe("Hi Noah Nguyen, Sakura Martial Arts at Northside Dojo");
  });

  it("escapes html in token values and leaves unknown tokens untouched", () => {
    expect(
      renderCampaignTokensForEmail("Hi {{studentName}} {{unknown}}", {
        ...TOKENS,
        studentName: "<b>Ava & Co</b>",
      }),
    ).toBe("Hi &lt;b&gt;Ava &amp; Co&lt;/b&gt; {{unknown}}");
  });

  it("leaves prototype keys untouched instead of crashing or leaking", () => {
    expect(
      renderCampaignTokensForEmail(
        "{{constructor}} {{__proto__}} {{toString}}",
        TOKENS,
      ),
    ).toBe("{{constructor}} {{__proto__}} {{toString}}");
  });

  it("escapes markdown active characters in token values", () => {
    expect(
      renderCampaignTokensForEmail("Hi {{studentName}}", {
        ...TOKENS,
        studentName: "[click](https://evil.test) *bold*",
      }),
    ).toBe("Hi \\[click\\]\\(https&#58;//evil\\.test\\) \\*bold\\*");

    expect(
      renderCampaignTokensForEmail("Hi {{studentName}}", {
        ...TOKENS,
        studentName: "Sam\n===",
      }),
    ).toBe("Hi Sam \\=\\=\\=");
  });
});

describe("sanitizeCampaignSubject", () => {
  it("strips CR/LF and collapses whitespace", () => {
    expect(sanitizeCampaignSubject("Hello\r\nBcc: evil@test\n  world")).toBe(
      "Hello Bcc: evil@test world",
    );
  });
});
