import { describe, expect, it } from "vitest";

import { parsePageWidth, resolvePageWidth } from "./page-width";

describe("parsePageWidth", () => {
  it("accepts every width mode and falls back to constrained", () => {
    expect(parsePageWidth("constrained")).toBe("constrained");
    expect(parsePageWidth("wide")).toBe("wide");
    expect(parsePageWidth("full")).toBe("full");
    expect(parsePageWidth("bogus")).toBe("constrained");
    expect(parsePageWidth(null)).toBe("constrained");
    expect(parsePageWidth(undefined)).toBe("constrained");
  });
});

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

  it("locks the learner portal to constrained regardless of the setting", () => {
    expect(resolvePageWidth("constrained", "/learn")).toBe("constrained");
    expect(resolvePageWidth("wide", "/learn")).toBe("constrained");
    expect(resolvePageWidth("full", "/learn/schedule")).toBe("constrained");
    expect(resolvePageWidth("full", "/learn/some-slug")).toBe("constrained");
  });

  it("forces the admin workspace and its descendants to full width", () => {
    expect(resolvePageWidth("constrained", "/admin")).toBe("full");
    expect(resolvePageWidth("constrained", "/admin/general")).toBe("full");
    expect(resolvePageWidth("wide", "/admin/users")).toBe("full");
    expect(resolvePageWidth("full", "/admin/learning/page-1")).toBe("full");
    expect(resolvePageWidth("constrained", "/administrator")).toBe(
      "constrained",
    );
  });
});
