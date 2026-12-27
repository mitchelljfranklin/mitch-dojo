import { describe, expect, it } from "vitest";

import {
  buildIcs,
  combineDateAndTime,
  formatIcsDateTime,
  formatIcsUtc,
} from "./ics";

describe("formatIcsDateTime", () => {
  it("formats a local wall-clock timestamp", () => {
    expect(formatIcsDateTime(new Date(2026, 8, 15, 18, 30, 0))).toBe(
      "20260915T183000",
    );
  });
});

describe("formatIcsUtc", () => {
  it("formats an absolute UTC timestamp for DTSTAMP", () => {
    expect(formatIcsUtc(new Date(Date.UTC(2026, 8, 15, 8, 30, 0)))).toBe(
      "20260915T083000Z",
    );
  });
});

describe("combineDateAndTime", () => {
  it("combines a UTC-midnight session date with its clock time", () => {
    const date = new Date(Date.UTC(2026, 8, 15));
    const combined = combineDateAndTime(date, "18:30");

    expect(combined.getFullYear()).toBe(2026);
    expect(combined.getMonth()).toBe(8);
    expect(combined.getDate()).toBe(15);
    expect(combined.getHours()).toBe(18);
    expect(combined.getMinutes()).toBe(30);
  });

  it("defaults a malformed time to midnight", () => {
    const combined = combineDateAndTime(new Date(Date.UTC(2026, 8, 15)), "");

    expect(combined.getHours()).toBe(0);
    expect(combined.getMinutes()).toBe(0);
  });
});

describe("buildIcs", () => {
  const event = {
    uid: "session-1@mitch-dojo",
    start: new Date(2026, 8, 15, 18, 0),
    end: new Date(2026, 8, 15, 19, 0),
    summary: "Karate, beginners; all ages",
    location: "Main Dojo",
  };

  it("wraps events in a VCALENDAR with LF-normalised CRLF line endings", () => {
    const ics = buildIcs([event], new Date(Date.UTC(2026, 8, 1, 9, 0)));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTAMP:20260901T090000Z");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("DTSTART:20260915T180000");
    expect(ics).toContain("DTEND:20260915T190000");
    expect(ics).toContain("LOCATION:Main Dojo");
    // Commas/semicolons in the summary are escaped.
    expect(ics).toContain("SUMMARY:Karate\\, beginners\\; all ages");
  });

  it("folds content lines longer than 75 octets", () => {
    const longSummary = "A".repeat(120);
    const ics = buildIcs([{ ...event, summary: longSummary }]);
    const lines = ics.split("\r\n");
    const summaryLines = lines.filter(
      (line) => line.startsWith("SUMMARY") || line.startsWith(" "),
    );
    expect(summaryLines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
    }
  });

  it("omits empty optional fields", () => {
    const ics = buildIcs([{ ...event, location: null, description: null }]);
    expect(ics).not.toContain("LOCATION:");
    expect(ics).not.toContain("DESCRIPTION:");
  });

  it("marks cancelled events with STATUS:CANCELLED", () => {
    const active = buildIcs([{ ...event, status: "SCHEDULED" }]);
    expect(active).not.toContain("STATUS:CANCELLED");
    const cancelled = buildIcs([{ ...event, status: "CANCELLED" }]);
    expect(cancelled).toContain("STATUS:CANCELLED");
  });
});
