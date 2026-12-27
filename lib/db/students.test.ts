import { describe, expect, it } from "vitest";

import { parseStudentSort } from "./students";

describe("parseStudentSort", () => {
  it("accepts the supported sorts and falls back to name", () => {
    expect(parseStudentSort("name")).toBe("name");
    expect(parseStudentSort("name-desc")).toBe("name-desc");
    expect(parseStudentSort("newest")).toBe("newest");
    expect(parseStudentSort("oldest")).toBe("oldest");
    expect(parseStudentSort("bogus")).toBe("name");
    expect(parseStudentSort(undefined)).toBe("name");
    expect(parseStudentSort(null)).toBe("name");
  });
});
