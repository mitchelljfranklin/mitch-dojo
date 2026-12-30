import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "./csp";

describe("buildContentSecurityPolicy", () => {
  it("does not allow unsafe-eval in production", () => {
    const policy = buildContentSecurityPolicy("nonce-123", false);
    expect(policy).toContain(
      "script-src 'self' 'nonce-nonce-123' 'strict-dynamic'",
    );
    expect(policy).not.toContain("unsafe-eval");
    expect(policy).toContain("report-uri /api/csp-report");
  });

  it("allows unsafe-eval only for the development runtime", () => {
    const policy = buildContentSecurityPolicy("nonce-123", true);
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).not.toContain("report-uri");
  });
});
