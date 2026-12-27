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

// Markdown active characters in user-supplied token values (names, location
// names) could otherwise inject links, emphasis or tables. Escape them before
// the HTML escaping so the value renders literally inside admin-authored copy.
const MARKDOWN_ESCAPE_PATTERN = /[\\`*_{}[\]()#+\-.!|~]/g;

export function escapeCampaignTokenValue(value: string): string {
  return value
    .replace(MARKDOWN_ESCAPE_PATTERN, "\\$&")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
