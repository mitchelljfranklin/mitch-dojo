import { describe, expect, it } from "vitest";

import {
  buildPortalChildCookie,
  PORTAL_CHILD_COOKIE,
  resolvePortalChildId,
} from "./portal-child";

const children = [{ id: "child-a" }, { id: "child-b" }];

describe("resolvePortalChildId", () => {
  it("returns the first child when nothing was requested", () => {
    expect(resolvePortalChildId(children, undefined)).toBe("child-a");
    expect(resolvePortalChildId(children, null)).toBe("child-a");
    expect(resolvePortalChildId(children, "")).toBe("child-a");
  });

  it("restores the last-viewed child from a valid remembered id", () => {
    expect(resolvePortalChildId(children, "child-b")).toBe("child-b");
  });

  it("lets a valid query child win over a stale cookie value", () => {
    // The page passes ?child= ?? cookie, so the requested id is whichever won.
    expect(resolvePortalChildId(children, "child-a")).toBe("child-a");
  });

  it("ignores unknown ids and falls back to the first child", () => {
    expect(resolvePortalChildId(children, "someone-elses-child")).toBe(
      "child-a",
    );
    expect(resolvePortalChildId([], "child-b")).toBeNull();
  });
});

describe("buildPortalChildCookie", () => {
  it("writes a scoped, long-lived, URL-encoded cookie", () => {
    expect(buildPortalChildCookie("child b")).toBe(
      `${PORTAL_CHILD_COOKIE}=child%20b; path=/portal; max-age=15552000; samesite=lax`,
    );
  });
});
