import { describe, expect, it } from "vitest";

import { isDangerousUploadMime, validateMagicBytes } from "./upload-validation";
import {
  isSupportedUploadExtension,
  SUPPORTED_UPLOAD_EXTENSIONS,
} from "./settings/file-settings";
import { fileSettingsSchema } from "./settings/schema";

describe("validateMagicBytes", () => {
  it("accepts valid signatures for every supported extension", () => {
    const samples: Record<string, Buffer> = {
      pdf: Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]),
      png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xdb]),
      gif: Buffer.from("GIF89a"),
      webp: Buffer.concat([
        Buffer.from("RIFF"),
        Buffer.alloc(4),
        Buffer.from("WEBP"),
      ]),
      docx: Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      xlsx: Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    };

    for (const extension of SUPPORTED_UPLOAD_EXTENSIONS) {
      expect(validateMagicBytes(extension, samples[extension]!)).toBe(true);
    }
  });

  it("rejects renamed HTML, SVG, scripts and executables", () => {
    const html = Buffer.from("<html><script>alert(1)</script></html>");
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);
    const htmlMime = Buffer.from("<!doctype html>");

    for (const extension of SUPPORTED_UPLOAD_EXTENSIONS) {
      expect(validateMagicBytes(extension, html)).toBe(false);
      expect(validateMagicBytes(extension, svg)).toBe(false);
      expect(validateMagicBytes(extension, exe)).toBe(false);
      expect(validateMagicBytes(extension, htmlMime)).toBe(false);
    }
  });

  it("fails closed for unknown extensions", () => {
    const pdf = Buffer.from("%PDF-1.7");
    for (const extension of ["exe", "html", "svg", "js", "zip", ""]) {
      expect(validateMagicBytes(extension, pdf)).toBe(false);
    }
  });

  it("requires the WEBP subtype marker for webp files", () => {
    const riffButNotWebp = Buffer.concat([
      Buffer.from("RIFF"),
      Buffer.alloc(4),
      Buffer.from("WAVE"),
    ]);
    expect(validateMagicBytes("webp", riffButNotWebp)).toBe(false);
  });

  it("rejects truncated buffers", () => {
    expect(validateMagicBytes("pdf", Buffer.from("%PD"))).toBe(false);
    expect(validateMagicBytes("png", Buffer.alloc(0))).toBe(false);
  });
});

describe("isDangerousUploadMime", () => {
  it("flags scriptable and executable MIME types regardless of case or spacing", () => {
    expect(isDangerousUploadMime("text/html")).toBe(true);
    expect(isDangerousUploadMime(" TEXT/HTML ")).toBe(true);
    expect(isDangerousUploadMime("image/svg+xml")).toBe(true);
    expect(isDangerousUploadMime("application/x-msdownload")).toBe(true);
    expect(isDangerousUploadMime("application/pdf")).toBe(false);
    expect(isDangerousUploadMime("application/octet-stream")).toBe(false);
  });
});

describe("file settings allowlist", () => {
  it("keeps only supported extensions with magic-byte validation", () => {
    expect(isSupportedUploadExtension("pdf")).toBe(true);
    expect(isSupportedUploadExtension("PDF")).toBe(true);
    expect(isSupportedUploadExtension("exe")).toBe(false);
    expect(isSupportedUploadExtension("html")).toBe(false);
    expect(isSupportedUploadExtension("svg")).toBe(false);

    expect(
      fileSettingsSchema.safeParse({
        maxUploadMb: 10,
        allowedExtensions: ["pdf", "exe"],
      }).success,
    ).toBe(false);
    expect(
      fileSettingsSchema.safeParse({
        maxUploadMb: 10,
        allowedExtensions: ["pdf", "png"],
      }).success,
    ).toBe(true);
  });
});
