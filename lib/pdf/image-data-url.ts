type ImageFormat = "png" | "jpeg" | "gif" | "webp";

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PNG_IEND = Buffer.from([
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function detectImageFormat(buffer: Buffer): ImageFormat | null {
  if (
    buffer.length >= PNG_SIGNATURE.length &&
    buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
  ) {
    return "png";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpeg";
  }
  if (buffer.length >= 6) {
    const gifHeader = buffer.subarray(0, 6).toString("ascii");
    if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
      return "gif";
    }
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function isValidPngStructure(buffer: Buffer): boolean {
  return (
    buffer.length >= PNG_SIGNATURE.length + PNG_IEND.length &&
    buffer.subarray(buffer.length - PNG_IEND.length).equals(PNG_IEND)
  );
}

function isValidJpegStructure(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[buffer.length - 2] === 0xff &&
    buffer[buffer.length - 1] === 0xd9
  );
}

// @react-pdf/renderer can only embed PNG and JPEG images. Format is detected
// from the bytes rather than the filename extension. GIF and WebP uploads
// (accepted by the logo/photo uploaders) are converted to PNG first with a
// lazy sharp import so PNG/JPEG and logo-less PDFs never load the native
// library.
export async function imageBufferToDataUrl(
  buffer: Buffer,
): Promise<string | null> {
  const format = detectImageFormat(buffer);
  if (format === "png") {
    if (!isValidPngStructure(buffer)) return null;
    return `data:image/png;base64,${buffer.toString("base64")}`;
  }
  if (format === "jpeg") {
    if (!isValidJpegStructure(buffer)) return null;
    return `data:image/jpeg;base64,${buffer.toString("base64")}`;
  }
  if (format === "gif" || format === "webp") {
    try {
      const sharpModule = await import("sharp");
      const sharp = sharpModule.default;
      const png = await sharp(buffer, { animated: false }).png().toBuffer();
      return `data:image/png;base64,${png.toString("base64")}`;
    } catch {
      return null;
    }
  }
  return null;
}

export async function loadPdfImageDataUrl(
  storageKey: string | null,
): Promise<string | null> {
  if (!storageKey) return null;
  const { storage } = await import("@/lib/storage");
  try {
    const file = await storage.read(storageKey);
    if (!file) return null;
    return await imageBufferToDataUrl(Buffer.from(file));
  } catch {
    return null;
  }
}
