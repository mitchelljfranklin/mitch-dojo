export const CAMPAIGN_TOKEN_KEYS = [
  "studentName",
  "appName",
  "locationName",
] as const;

export type CampaignTokenKey = (typeof CAMPAIGN_TOKEN_KEYS)[number];

export type CampaignTokens = Record<CampaignTokenKey, string>;

export function escapeCampaignTokenValue(value: string): string {
  return value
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
    key in tokens && tokens[key as CampaignTokenKey] !== undefined
      ? tokens[key as CampaignTokenKey]!
      : match,
  );
}

export function renderCampaignTokensForEmail(
  template: string,
  tokens: CampaignTokens,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!(key in tokens)) return match;
    return escapeCampaignTokenValue(tokens[key as CampaignTokenKey]);
  });
}
