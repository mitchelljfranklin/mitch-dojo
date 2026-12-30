import { describe, expect, it } from "vitest";

import { parseCsvRows, parseCsvWithHeaders } from "./csv-parser";

describe("parseCsvRows", () => {
  it("parses LF and CRLF rows with empty cells preserved", () => {
    expect(parseCsvRows("Name,Age,Note\nAda,36,\nGrace,85,math\r\n")).toEqual([
      ["Name", "Age", "Note"],
      ["Ada", "36", ""],
      ["Grace", "85", "math"],
    ]);
  });

  it("parses quoted fields with commas, newlines and escaped quotes", () => {
    const text = 'Name,Notes\n"Patel, Maya","Said ""hello""\nsecond line"\n';
    expect(parseCsvRows(text)).toEqual([
      ["Name", "Notes"],
      ["Patel, Maya", 'Said "hello"\nsecond line'],
    ]);
  });

  it("returns no rows for empty text and preserves blank lines as empty rows", () => {
    expect(parseCsvRows("")).toEqual([]);
    expect(parseCsvRows("\n\n")).toEqual([[""], [""]]);
    expect(parseCsvRows("A,B\n1,2\n\n")).toEqual([
      ["A", "B"],
      ["1", "2"],
      [""],
    ]);
  });

  it("preserves an empty line in the middle as a single empty cell row", () => {
    expect(parseCsvRows("A,B\n1,2\n\n3,4")).toEqual([
      ["A", "B"],
      ["1", "2"],
      [""],
      ["3", "4"],
    ]);
  });
});

describe("parseCsvWithHeaders", () => {
  it("lowercases and trims headers and trims cell values", () => {
    expect(
      parseCsvWithHeaders(
        " Email , FirstName ,LastName\n a@b.test , Ada , Lee \n",
      ),
    ).toEqual([{ email: "a@b.test", firstname: "Ada", lastname: "Lee" }]);
  });

  it("fills missing columns with empty strings and skips blank rows", () => {
    expect(
      parseCsvWithHeaders(
        "Email,FirstName,LastName\nada@example.test,Ada\n,,\n",
      ),
    ).toEqual([{ email: "ada@example.test", firstname: "Ada", lastname: "" }]);
  });

  it("returns no records without a data row", () => {
    expect(parseCsvWithHeaders("")).toEqual([]);
    expect(parseCsvWithHeaders("Email,Name")).toEqual([]);
    expect(parseCsvWithHeaders("Email,Name\n")).toEqual([]);
  });
});
