import { describe, expect, it } from "vitest";

import {
  formatExtensionList,
  isAllowedUploadExtension,
  parseExtensionList,
  resolveUploadLimits,
} from "./file-settings";

describe("file settings helpers", () => {
  it("parses comma-separated extensions, trimming dots and whitespace", () => {
    expect(parseExtensionList(" PDF, .png , jpg,, ")).toEqual([
      "pdf",
      "png",
      "jpg",
    ]);
    expect(formatExtensionList(["pdf", "png"])).toBe("pdf, png");
  });

  it("resolves megabytes to bytes and a lowercase allowlist", () => {
    const limits = resolveUploadLimits({
      maxUploadMb: 5,
      allowedExtensions: ["PDF", "png"],
    });
    expect(limits.maxUploadBytes).toBe(5 * 1024 * 1024);
    expect(isAllowedUploadExtension("pdf", limits)).toBe(true);
    expect(isAllowedUploadExtension("exe", limits)).toBe(false);
  });
});
