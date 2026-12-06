import path from "node:path";

import { Font } from "@react-pdf/renderer";

// Bundled OFL fonts. @react-pdf has no per-glyph fallback, so each PDF picks
// one family for its locale; every weight and style is registered on it.
export type PdfFontFamily =
  | "NotoSans"
  | "NotoSansArabic"
  | "NotoSansDevanagari"
  | "NotoSansJP"
  | "NotoSansKR"
  | "NotoSansSC";

const FONT_DIR = path.join(process.cwd(), "lib", "pdf", "fonts");

function fontPath(filename: string): string {
  return path.join(FONT_DIR, filename);
}

type ItalicFaces = {
  regular: string;
  bold: string;
};

// Only Latin Noto Sans ships true italics. The Arabic, Devanagari and CJK
// families have no italic face, so their upright files are registered a second
// time under `fontStyle: italic`: italic Markdown then renders upright instead
// of failing to resolve the font.
function registerFamily(
  family: PdfFontFamily,
  regular: string,
  bold: string,
  italic?: ItalicFaces,
): void {
  Font.register({
    family,
    fonts: [
      { src: fontPath(regular), fontWeight: "normal" },
      { src: fontPath(bold), fontWeight: "bold" },
      {
        src: fontPath(italic?.regular ?? regular),
        fontWeight: "normal",
        fontStyle: "italic",
      },
      {
        src: fontPath(italic?.bold ?? bold),
        fontWeight: "bold",
        fontStyle: "italic",
      },
    ],
  });
}

let registered = false;

export function registerPdfFonts(): void {
  if (registered) return;

  registerFamily("NotoSans", "NotoSans-Regular.ttf", "NotoSans-Bold.ttf", {
    regular: "NotoSans-Italic.ttf",
    bold: "NotoSans-BoldItalic.ttf",
  });
  registerFamily(
    "NotoSansArabic",
    "NotoSansArabic-Regular.ttf",
    "NotoSansArabic-Bold.ttf",
  );
  registerFamily(
    "NotoSansDevanagari",
    "NotoSansDevanagari-Regular.ttf",
    "NotoSansDevanagari-Bold.ttf",
  );
  registerFamily("NotoSansJP", "NotoSansJP-Regular.otf", "NotoSansJP-Bold.otf");
  registerFamily("NotoSansKR", "NotoSansKR-Regular.otf", "NotoSansKR-Bold.otf");
  registerFamily("NotoSansSC", "NotoSansSC-Regular.otf", "NotoSansSC-Bold.otf");

  registered = true;
}

export function pdfFontFamily(locale: string): PdfFontFamily {
  const base = locale.split("-")[0]?.toLowerCase() ?? "en";
  switch (base) {
    case "ar":
      return "NotoSansArabic";
    case "hi":
      return "NotoSansDevanagari";
    case "ja":
      return "NotoSansJP";
    case "ko":
      return "NotoSansKR";
    case "zh":
      return "NotoSansSC";
    default:
      return "NotoSans";
  }
}
