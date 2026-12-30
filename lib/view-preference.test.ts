import { describe, expect, it } from "vitest";

import {
  parseClassesListView,
  parseListView,
  parseSidebarOpen,
  parseStudentListView,
} from "./view-preference";

describe("list view preference parsing", () => {
  it("defaults vendor-style lists to cards", () => {
    expect(parseListView("cards")).toBe("cards");
    expect(parseListView("rows")).toBe("rows");
    expect(parseListView(undefined)).toBe("cards");
    expect(parseListView("bogus")).toBe("cards");
  });

  it("defaults the student list to rows", () => {
    expect(parseStudentListView("rows")).toBe("rows");
    expect(parseStudentListView("cards")).toBe("cards");
    expect(parseStudentListView(undefined)).toBe("rows");
    expect(parseStudentListView(null)).toBe("rows");
    expect(parseStudentListView("bogus")).toBe("rows");
  });

  it("defaults the classes list to cards", () => {
    expect(parseClassesListView("rows")).toBe("rows");
    expect(parseClassesListView("cards")).toBe("cards");
    expect(parseClassesListView(undefined)).toBe("cards");
    expect(parseClassesListView(null)).toBe("cards");
    expect(parseClassesListView("bogus")).toBe("cards");
  });

  it("parses the remembered sidebar state and defaults to expanded", () => {
    expect(parseSidebarOpen("true")).toBe(true);
    expect(parseSidebarOpen("false")).toBe(false);
    expect(parseSidebarOpen(undefined)).toBe(true);
    expect(parseSidebarOpen(null)).toBe(true);
    expect(parseSidebarOpen("bogus")).toBe(true);
  });
});
