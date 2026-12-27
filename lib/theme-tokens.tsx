import { getAppearanceSettings } from "@/lib/settings";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (channel: number) =>
    clamp(Math.round(channel), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsl(hex: string): [number, number, number] {
  const rgb = hexToRgb(hex) ?? [0, 0, 0];
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
  }
  return [h / 6, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hueToRgb = (p: number, q: number, t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };

  if (s === 0) return rgbToHex(l * 255, l * 255, l * 255);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return rgbToHex(
    hueToRgb(p, q, h + 1 / 3) * 255,
    hueToRgb(p, q, h) * 255,
    hueToRgb(p, q, h - 1 / 3) * 255,
  );
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG contrast ratio between two hex colours.
export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function foregroundFor(hex: string): string {
  return relativeLuminance(hex) > 0.4 ? "oklch(0.205 0 0)" : "oklch(0.985 0 0)";
}

// A readable text colour for a tinted label. Tints sit on a known surface
// (light card or dark background), so this walks the tint's lightness toward
// black (light surface) or white (dark surface) until it clears 4.5:1.
export function textColorForTint(tint: string, surface: string): string {
  const surfaceIsLight = relativeLuminance(surface) > 0.5;
  const [h, s, initialL] = hexToHsl(tint);
  let lightness = initialL;
  let current = tint;

  for (let index = 0; index < 40; index += 1) {
    if (contrastRatio(current, surface) >= 4.5) return current;
    lightness = clamp(
      surfaceIsLight ? lightness - 0.05 : lightness + 0.05,
      0,
      1,
    );
    current = hslToHex(h, s, lightness);
  }
  return surfaceIsLight ? "#111827" : "#f9fafb";
}

// A same-hue lightening of a custom primary for dark mode so a dark brand
// primary does not disappear on the dark background.
export function accentForDarkBackground(
  tint: string,
  minLuminance = 0.5,
): string {
  const [h, s, initialL] = hexToHsl(tint);
  let lightness = initialL;
  let current = tint;

  for (let index = 0; index < 40; index += 1) {
    if (relativeLuminance(current) >= minLuminance) return current;
    lightness = clamp(lightness + 0.05, 0, 1);
    current = hslToHex(h, s, lightness);
  }
  return "#a5b4fc";
}

export async function ThemeTokens() {
  const appearance = await getAppearanceSettings().catch((err) => {
    console.error(
      "Failed to load appearance settings for theme tokens:",
      err instanceof Error ? err.message : String(err),
    );
    return {
      primaryHex: "",
      secondaryHex: "",
      borderRadius: 10,
      logoKey: "",
    };
  });
  const { primaryHex, secondaryHex, borderRadius } = appearance;

  // Primary/secondary (and their ring/sidebar tokens) are neutral tokens that
  // shadcn inverts between themes — light uses a dark primary, dark uses a light
  // one. Applying a single custom value to both themes makes e.g. a dark brand
  // primary invisible on the dark background. So the brand neutrals are scoped
  // to light mode; dark mode gets a same-hue lightening of a custom primary and
  // otherwise keeps shadcn's tuned dark palette. RAG colours and radius are
  // theme-agnostic, so they apply to both.
  const lightOnlyTokens: string[] = [];
  const darkTokens: string[] = [];
  const universalTokens: string[] = [];

  if (primaryHex) {
    const primaryForeground = foregroundFor(primaryHex);
    lightOnlyTokens.push(`--primary: ${primaryHex};`);
    lightOnlyTokens.push(`--primary-foreground: ${primaryForeground};`);
    lightOnlyTokens.push(
      `--primary-text: ${textColorForTint(primaryHex, "#ffffff")};`,
    );
    lightOnlyTokens.push(`--ring: ${primaryHex};`);
    lightOnlyTokens.push(`--sidebar-primary: ${primaryHex};`);
    lightOnlyTokens.push(`--sidebar-primary-foreground: ${primaryForeground};`);

    const darkAccent = accentForDarkBackground(primaryHex);
    darkTokens.push(`--primary: ${darkAccent};`);
    darkTokens.push(`--primary-foreground: ${foregroundFor(darkAccent)};`);
    darkTokens.push(
      `--primary-text: ${textColorForTint(darkAccent, "#18181b")};`,
    );
  }

  if (secondaryHex) {
    lightOnlyTokens.push(`--secondary: ${secondaryHex};`);
    lightOnlyTokens.push(
      `--secondary-foreground: ${foregroundFor(secondaryHex)};`,
    );
  }

  universalTokens.push(`--radius: ${borderRadius / 16}rem;`);

  if (
    lightOnlyTokens.length === 0 &&
    darkTokens.length === 0 &&
    universalTokens.length === 0
  ) {
    return null;
  }

  const css = [
    lightOnlyTokens.length > 0
      ? `:root:not(.dark) { ${lightOnlyTokens.join(" ")} }`
      : "",
    darkTokens.length > 0 ? `.dark { ${darkTokens.join(" ")} }` : "",
    universalTokens.length > 0 ? `:root { ${universalTokens.join(" ")} }` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
