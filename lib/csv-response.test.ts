import { describe, expect, it } from "vitest";

import { csvResponse } from "./csv-response";

describe("csvResponse", () => {
  it("returns a BOM-preserving CSV download with no-store caching", async () => {
    const csv = '\uFEFFName,Status\r\n"Ada","Active"';
    const response = csvResponse(csv, "students-2026-12-30.csv");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/csv; charset=utf-8",
    );
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="students-2026-12-30.csv"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 3).toString("hex")).toBe("efbbbf");
    expect(bytes.subarray(3).toString("utf8")).toBe(
      'Name,Status\r\n"Ada","Active"',
    );
  });
});
