import { escapeEmailBodyTokenValue } from "@/lib/email/token-escaping";

export const CAMPAIGN_TOKEN_KEYS = [
  "studentName",
  "appName",
  "locationName",
] as const;

export type CampaignTokenKey = (typeof CAMPAIGN_TOKEN_KEYS)[number];

export type CampaignTokens = Record<CampaignTokenKey, string>;

function hasOwnToken(
  tokens: Partial<CampaignTokens>,
  key: string,
): key is CampaignTokenKey {
  return Object.hasOwn(tokens, key);
}

// Markdown/HTML-active characters in user-supplied token values (names,
// location names) could otherwise inject links, formatting or tables.
export function escapeCampaignTokenValue(value: string): string {
  return escapeEmailBodyTokenValue(value);
}

export function replaceCampaignTokens(
  template: string,
  tokens: Partial<CampaignTokens>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    hasOwnToken(tokens, key) && tokens[key] !== undefined
      ? tokens[key]!
      : match,
  );
}

export function renderCampaignTokensForEmail(
  template: string,
  tokens: CampaignTokens,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!hasOwnToken(tokens, key)) return match;
    return escapeCampaignTokenValue(tokens[key] ?? "");
  });
}

export function sanitizeCampaignSubject(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
