import { describe, expect, it } from "vitest";

import {
  buildPageHref,
  clampPage,
  getTotalPages,
  normalizeSearchParams,
  parseDateParam,
  parseIdParam,
  parsePageParam,
  parsePageSizeParam,
} from "@/lib/query-params";

describe("normalizeSearchParams", () => {
  it("keeps the first value of repeated params and drops missing ones", () => {
    expect(
      normalizeSearchParams({
        q: ["alpha", "beta"],
        page: "2",
        empty: undefined,
        none: [],
      }),
    ).toEqual({ q: "alpha", page: "2" });
  });
});

describe("parseIdParam", () => {
  it("keeps well-formed ids and trims whitespace", () => {
    expect(parseIdParam("cm123abc-XYZ_9")).toBe("cm123abc-XYZ_9");
    expect(parseIdParam("  abc  ")).toBe("abc");
    expect(parseIdParam("a".repeat(64))).toBe("a".repeat(64));
  });

  it("drops blank, oversized and malformed ids", () => {
    expect(parseIdParam(undefined)).toBeUndefined();
    expect(parseIdParam("   ")).toBeUndefined();
    expect(parseIdParam("bad id!")).toBeUndefined();
    expect(parseIdParam("a".repeat(65))).toBeUndefined();
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(parseIdParam(["cm123", "other"])).toBe("cm123");
    expect(parseIdParam([""])).toBeUndefined();
    expect(parseIdParam([])).toBeUndefined();
  });
});

describe("parsePageParam", () => {
  it("keeps a positive integer", () => {
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(7)).toBe(7);
  });

  it("falls back for anything Prisma would reject", () => {
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam("")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-2")).toBe(1);
    expect(parsePageParam(Number.NaN)).toBe(1);
    expect(parsePageParam(2.5)).toBe(1);
  });

  it("honours a custom fallback", () => {
    expect(parsePageParam("nope", 4)).toBe(4);
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(parsePageParam(["3", "4"])).toBe(3);
    expect(parsePageParam(["nope", "3"])).toBe(1);
  });
});

describe("pagination helpers", () => {
  it("returns at least one page for any total", () => {
    expect(getTotalPages(0, 25)).toBe(1);
    expect(getTotalPages(25, 25)).toBe(1);
    expect(getTotalPages(26, 25)).toBe(2);
  });

  it("clamps pages into the valid range", () => {
    expect(clampPage(0, 5)).toBe(1);
    expect(clampPage(3, 5)).toBe(3);
    expect(clampPage(999, 5)).toBe(5);
    expect(clampPage(999, 0)).toBe(1);
  });

  it("builds canonical page links while preserving filters", () => {
    expect(
      buildPageHref(
        "/students",
        { status: "ACTIVE", page: "999", query: undefined },
        2,
      ),
    ).toBe("/students?status=ACTIVE&page=2");
    expect(
      buildPageHref("/students", { status: "ACTIVE", page: "999" }, 1),
    ).toBe("/students?status=ACTIVE");
    expect(buildPageHref("/students", {}, 1)).toBe("/students");
    expect(
      buildPageHref(
        "/admin/audit",
        { auditPage: "999", auditPageSize: "50", action: "USER_LOGIN" },
        3,
        "auditPage",
      ),
    ).toBe("/admin/audit?auditPageSize=50&action=USER_LOGIN&auditPage=3");
  });
});

describe("parsePageSizeParam", () => {
  it("keeps a positive integer within the cap", () => {
    expect(parsePageSizeParam("25", 10)).toBe(25);
    expect(parsePageSizeParam(50, 10)).toBe(50);
  });

  it("falls back for zero, negatives and non-numbers", () => {
    expect(parsePageSizeParam(undefined, 10)).toBe(10);
    expect(parsePageSizeParam("", 10)).toBe(10);
    expect(parsePageSizeParam("abc", 10)).toBe(10);
    expect(parsePageSizeParam("0", 10)).toBe(10);
    expect(parsePageSizeParam("-5", 10)).toBe(10);
  });

  it("clamps a request that would pull the whole table", () => {
    expect(parsePageSizeParam("100000", 10)).toBe(100);
    expect(parsePageSizeParam("100000", 10, 25)).toBe(25);
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(parsePageSizeParam(["25", "50"], 10)).toBe(25);
  });
});

describe("parseDateParam", () => {
  it("builds a local calendar date at the start of the day", () => {
    const date = parseDateParam("2026-02-03");
    expect(date).not.toBeNull();
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(1);
    expect(date?.getDate()).toBe(3);
    expect(date?.getHours()).toBe(0);
  });

  it("snaps to the end of the day when asked", () => {
    const date = parseDateParam("2026-02-03", true);
    expect(date?.getHours()).toBe(23);
    expect(date?.getMinutes()).toBe(59);
    expect(date?.getSeconds()).toBe(59);
    expect(date?.getMilliseconds()).toBe(999);
  });

  it("rejects anything that is not a real calendar date", () => {
    expect(parseDateParam(undefined)).toBeNull();
    expect(parseDateParam("")).toBeNull();
    expect(parseDateParam("   ")).toBeNull();
    expect(parseDateParam("nonsense")).toBeNull();
    expect(parseDateParam("2026-13-01")).toBeNull();
    expect(parseDateParam("2026-02-31")).toBeNull();
    expect(parseDateParam("2026-02-03T10:00")).toBeNull();
  });

  it("uses the first value when a parameter is repeated", () => {
    const date = parseDateParam(["2026-02-03", "2026-03-04"]);
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(1);
    expect(date?.getDate()).toBe(3);
  });
});
