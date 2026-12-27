import { getAppearanceSettings } from "@/lib/settings";
import {
  accentForDarkBackground,
  foregroundFor,
  isValidHexColor,
  textColorForTint,
} from "./theme-colors";

export {
  accentForDarkBackground,
  contrastRatio,
  foregroundFor,
  relativeLuminance,
  textColorForTint,
} from "./theme-colors";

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
  const { borderRadius } = appearance;
  // Defense in depth: only strict #RRGGBB values ever reach the injected CSS
  // string, even if a malformed value somehow reached the settings store.
  const primaryHex = isValidHexColor(appearance.primaryHex)
    ? appearance.primaryHex
    : "";
  const secondaryHex = isValidHexColor(appearance.secondaryHex)
    ? appearance.secondaryHex
    : "";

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

  const safeBorderRadius = Number.isFinite(borderRadius)
    ? Math.min(Math.max(borderRadius, 0), 16)
    : 10;
  universalTokens.push(`--radius: ${safeBorderRadius / 16}rem;`);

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
