const MARKDOWN_ESCAPE_PATTERN = /[\\`*_{}[\]()#+\-.!|~=]/g;

// Only internal, generated links are rendered as live markdown links in email
// bodies; every other token is treated as untrusted user/record text.
const TRUSTED_EMAIL_BODY_TOKENS = new Set(["portalUrl", "resetUrl"]);

// Markdown body token values: collapse line breaks so a value cannot open a
// new block (heading/list/table), escape markdown active characters, then
// HTML-escape because `marked` does not sanitise embedded markup.
export function escapeEmailBodyTokenValue(value: string): string {
  return (
    value
      .replace(/\r\n?|\n/g, " ")
      .replace(MARKDOWN_ESCAPE_PATTERN, "\\$&")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      // Prevent GFM autolinks (`https://…`, bare emails) inside token values;
      // the entities render as the original characters in the email body.
      .replace(/:/g, "&#58;")
      .replace(/@/g, "&#64;")
  );
}

export function sanitizeEmailSubjectLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ");
}

export function replaceEmailTokens(
  text: string,
  tokens: Record<string, string>,
  transform: (key: string, value: string) => string,
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    Object.hasOwn(tokens, key) ? transform(key, tokens[key] ?? "") : match,
  );
}

// Subjects are plain text headers: never HTML-escape token values there, but
// strip CR/LF to prevent header/line injection. Preserve other template
// whitespace.
export function resolveEmailSubjectTokens(
  template: string,
  tokens: Record<string, string>,
): string {
  return sanitizeEmailSubjectLine(
    replaceEmailTokens(template, tokens, (_key, value) => value),
  );
}

export function resolveEmailBodyTokens(
  template: string,
  tokens: Record<string, string>,
): string {
  return replaceEmailTokens(template, tokens, (key, value) =>
    TRUSTED_EMAIL_BODY_TOKENS.has(key)
      ? sanitizeEmailSubjectLine(value)
      : escapeEmailBodyTokenValue(value),
  );
}
