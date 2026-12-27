import { describe, expect, it } from "vitest";

import { resolvePageWidth } from "./page-width";

describe("resolvePageWidth", () => {
  it("keeps the global setting for unlisted routes", () => {
    expect(resolvePageWidth("constrained", "/profile")).toBe("constrained");
    expect(resolvePageWidth("wide", "/profile")).toBe("wide");
    expect(resolvePageWidth("full", "/profile")).toBe("full");
  });

  it("forces full-width routes regardless of the setting", () => {
    expect(resolvePageWidth("constrained", "/dashboard")).toBe("full");
    expect(resolvePageWidth("wide", "/analytics")).toBe("full");
  });

  it("matches exact and prefixed routes", () => {
    expect(resolvePageWidth("constrained", "/students")).toBe("wide");
    expect(resolvePageWidth("constrained", "/students/123")).toBe("wide");
  });

  it("keeps the learner portal constrained", () => {
    expect(resolvePageWidth("constrained", "/learn")).toBe("constrained");
    expect(resolvePageWidth("constrained", "/learn/schedule")).toBe(
      "constrained",
    );
    expect(resolvePageWidth("constrained", "/learn/some-slug")).toBe(
      "constrained",
    );
  });

  it("does not over-widen a non-prefixed admin route", () => {
    expect(resolvePageWidth("constrained", "/admin/general")).toBe(
      "constrained",
    );
    expect(resolvePageWidth("constrained", "/admin/users")).toBe("wide");
  });
});
