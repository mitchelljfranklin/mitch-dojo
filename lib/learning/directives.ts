// Helpers for the layout directives used by the learning editor. Directives are
// preferred over raw HTML because they stay readable in the Markdown source and
// are safe to render.
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(withHash)
    ? withHash.toLowerCase()
    : null;
}

// MDXEditor/remark-directive puts `{#c81e1e}` in `id`, while an explicit
// `{color="#c81e1e"}` uses `color`. Accept both.
export function readDirectiveColor(
  attributes: Record<string, unknown> | undefined,
): string | null {
  if (!attributes) return null;
  return normalizeHexColor(attributes.color ?? attributes.id);
}

// The editor inserts a directive in place of the selection, so any selected
// Markdown becomes the directive's content instead of being discarded.
export function buildColorDirective(
  selectionMarkdown: string,
  color: string,
  fallback: string,
): string | null {
  const normalized = normalizeHexColor(color);
  if (!normalized) return null;
  const content = selectionMarkdown.trim() || fallback;
  return `:color[${content}]{color="${normalized}"}`;
}

export function buildCenterDirective(
  selectionMarkdown: string,
  fallback: string,
): string {
  const content = selectionMarkdown.trim() || fallback;
  return `\n:::center\n${content}\n:::\n`;
}
