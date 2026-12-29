import { describe, expect, it } from "vitest";

import {
  buildPortalHref,
  legacyPortalHashTab,
  parsePortalTab,
} from "./portal-tabs";

describe("parsePortalTab", () => {
  it("accepts known tabs and falls back to overview", () => {
    expect(parsePortalTab("documents")).toBe("documents");
    expect(parsePortalTab(undefined)).toBe("overview");
    expect(parsePortalTab("")).toBe("overview");
    expect(parsePortalTab("unknown")).toBe("overview");
    expect(parsePortalTab("__proto__")).toBe("overview");
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(parsePortalTab(["billing", "details"])).toBe("billing");
    expect(parsePortalTab(["bad", "billing"])).toBe("overview");
    expect(parsePortalTab([])).toBe("overview");
  });
});

describe("buildPortalHref", () => {
  it("omits the default tab and includes a child when present", () => {
    expect(buildPortalHref({})).toBe("/portal");
    expect(buildPortalHref({ tab: "overview" })).toBe("/portal");
    expect(buildPortalHref({ tab: "classes" })).toBe("/portal?tab=classes");
    expect(buildPortalHref({ tab: "billing", childId: "child-1" })).toBe(
      "/portal?tab=billing&child=child-1",
    );
    expect(buildPortalHref({ childId: "child-1" })).toBe(
      "/portal?child=child-1",
    );
  });
});

describe("legacyPortalHashTab", () => {
  it("maps old section hashes to their tabs", () => {
    expect(legacyPortalHashTab("#documents")).toBe("documents");
    expect(legacyPortalHashTab("#account")).toBe("billing");
    expect(legacyPortalHashTab("#details")).toBe("details");
    expect(legacyPortalHashTab("#attendance")).toBe("progress");
    expect(legacyPortalHashTab("#upcoming")).toBe("classes");
    expect(legacyPortalHashTab("#unknown")).toBeNull();
    expect(legacyPortalHashTab("#DOCUMENTS")).toBe("documents");
  });

  it("ignores inherited object keys", () => {
    expect(legacyPortalHashTab("#__proto__")).toBeNull();
    expect(legacyPortalHashTab("#constructor")).toBeNull();
    expect(legacyPortalHashTab("#toString")).toBeNull();
  });
});
