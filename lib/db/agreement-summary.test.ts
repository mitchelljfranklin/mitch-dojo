import { describe, expect, it } from "vitest";

import { summarizeDocumentSignatures } from "./agreement-summary";

describe("summarizeDocumentSignatures", () => {
  it("counts current and stale signatures", () => {
    expect(summarizeDocumentSignatures(2, [2, 2, 1, 0])).toEqual({
      total: 4,
      current: 2,
      stale: 2,
    });
  });

  it("returns zeroes when there are no signatures", () => {
    expect(summarizeDocumentSignatures(0, [])).toEqual({
      total: 0,
      current: 0,
      stale: 0,
    });
  });

  it("treats every signature as current at the active version", () => {
    expect(summarizeDocumentSignatures(3, [3, 3, 3])).toEqual({
      total: 3,
      current: 3,
      stale: 0,
    });
  });
});
