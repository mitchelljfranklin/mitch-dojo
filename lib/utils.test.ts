import { describe, expect, it } from "vitest";

import { csvEscape, formatClassTime, formatDateUtc } from "./utils";

describe("csvEscape", () => {
  it("quotes and doubles embedded quotes", () => {
    expect(csvEscape('Ava "Ace" Nguyen')).toBe('"Ava ""Ace"" Nguyen"');
    expect(csvEscape(null)).toBe('""');
  });

  it("neutralises formula injection with a leading apostrophe", () => {
    expect(csvEscape('=HYPERLINK("https://evil.test")')).toBe(
      '"\'=HYPERLINK(""https://evil.test"")"',
    );
    expect(csvEscape("+1+1")).toBe('"\'+1+1"');
    expect(csvEscape("-2+3")).toBe('"\'-2+3"');
    expect(csvEscape("@SUM(A1)")).toBe('"\'@SUM(A1)"');
    expect(csvEscape("\t=1")).toBe('"\'\t=1"');
  });

  it("neutralises formulas hidden behind leading whitespace or newlines", () => {
    expect(csvEscape("  =1+1")).toBe('"\'  =1+1"');
    expect(csvEscape('\n=HYPERLINK("https://evil.test")')).toBe(
      `"'\n=HYPERLINK(""https://evil.test"")"`,
    );
    expect(csvEscape(" \t+1")).toBe('"\' \t+1"');
    expect(csvEscape("\r\n-2")).toBe('"\'\r\n-2"');
    expect(csvEscape("   @SUM(A1)")).toBe('"\'   @SUM(A1)"');
  });

  it("leaves ordinary values untouched apart from quoting", () => {
    expect(csvEscape("Noah Nguyen")).toBe('"Noah Nguyen"');
    expect(csvEscape("  Noah Nguyen")).toBe('"  Noah Nguyen"');
    expect(csvEscape("\nNoah Nguyen")).toBe('"\nNoah Nguyen"');
    expect(csvEscape(42)).toBe('"42"');
  });
});

describe("formatClassTime", () => {
  it("renders the calendar day and start time without a course name", () => {
    expect(formatClassTime("2026-10-12", "18:00")).toBe("12 Oct 2026 at 18:00");
  });

  it("renders just the day when no time is given", () => {
    expect(formatClassTime("2026-10-12", null)).toBe("12 Oct 2026");
  });

  it("returns null without a date", () => {
    expect(formatClassTime(null, "18:00")).toBeNull();
    expect(formatClassTime("", null)).toBeNull();
  });
});

describe("formatDateUtc", () => {
  it("formats a UTC-midnight instant on the correct calendar day", () => {
    expect(formatDateUtc("2026-10-12T00:00:00.000Z")).toBe("12 Oct 2026");
  });
});
