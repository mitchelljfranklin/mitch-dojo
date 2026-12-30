import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  storage: { read: mocks.read },
}));

const { imageBufferToDataUrl, loadPdfImageDataUrl } =
  await import("./image-data-url");

async function sampleImage(format: "png" | "jpeg" | "gif" | "webp") {
  return sharp({
    create: {
      width: 4,
      height: 4,
      channels: 3,
      background: { r: 20, g: 120, b: 200 },
    },
  })
    .toFormat(format)
    .toBuffer();
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("imageBufferToDataUrl", () => {
  it("keeps valid PNG and JPEG bytes inline with their MIME types", async () => {
    const png = await sampleImage("png");
    const jpeg = await sampleImage("jpeg");

    expect(await imageBufferToDataUrl(png)).toBe(
      `data:image/png;base64,${png.toString("base64")}`,
    );
    expect(await imageBufferToDataUrl(jpeg)).toBe(
      `data:image/jpeg;base64,${jpeg.toString("base64")}`,
    );
  });

  it("converts GIF and WebP images to PNG regardless of the filename extension", async () => {
    for (const format of ["gif", "webp"] as const) {
      const source = await sampleImage(format);
      const dataUrl = await imageBufferToDataUrl(source);
      expect(dataUrl?.startsWith("data:image/png;base64,")).toBe(true);
      const decoded = Buffer.from(dataUrl!.split(",")[1]!, "base64");
      const metadata = await sharp(decoded).metadata();
      expect(metadata.format).toBe("png");
      expect(metadata.width).toBe(4);
      expect(metadata.height).toBe(4);
    }

    // A WebP payload saved under a .png key is still detected and converted.
    const webp = await sampleImage("webp");
    const mismatched = await imageBufferToDataUrl(webp);
    expect(mismatched?.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("returns null for corrupt PNG/JPEG and invalid or unsupported data", async () => {
    const png = await sampleImage("png");
    const jpeg = await sampleImage("jpeg");
    expect(await imageBufferToDataUrl(png.subarray(0, 20))).toBeNull();
    expect(await imageBufferToDataUrl(jpeg.subarray(0, 12))).toBeNull();
    expect(await imageBufferToDataUrl(Buffer.from("not an image"))).toBeNull();
    expect(
      await imageBufferToDataUrl(
        Buffer.from([
          0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x00, 0x00, 0x00, 0x00,
        ]),
      ),
    ).toBeNull();
    expect(await imageBufferToDataUrl(Buffer.alloc(0))).toBeNull();
  });
});

describe("loadPdfImageDataUrl", () => {
  it("loads and converts a stored WebP logo or photo", async () => {
    const webp = await sampleImage("webp");
    mocks.read.mockResolvedValue(webp);

    const dataUrl = await loadPdfImageDataUrl("brand/logo.png");

    expect(mocks.read).toHaveBeenCalledWith("brand/logo.png");
    expect(dataUrl?.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("returns null when there is no key, no file, or storage fails", async () => {
    expect(await loadPdfImageDataUrl(null)).toBeNull();
    expect(mocks.read).not.toHaveBeenCalled();

    mocks.read.mockResolvedValueOnce(null);
    expect(await loadPdfImageDataUrl("missing.gif")).toBeNull();

    mocks.read.mockRejectedValueOnce(new Error("storage unavailable"));
    expect(await loadPdfImageDataUrl("broken.webp")).toBeNull();
  });
});
