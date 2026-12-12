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

export type ColorSelectionProblem = "blocks" | "brackets";

function hasUnbalancedBrackets(markdown: string): boolean {
  let depth = 0;
  for (let index = 0; index < markdown.length; index += 1) {
    const character = markdown[index];
    if (character === "\\") {
      index += 1;
      continue;
    }
    if (character === "[") depth += 1;
    if (character === "]") {
      depth -= 1;
      if (depth < 0) return true;
    }
  }
  return depth !== 0;
}

// A text directive is inline, so a selection spanning two blocks cannot be
// wrapped without corrupting one of them. A stray bracket would also close the
// directive label early. Callers should ask for a narrower selection instead of
// inserting a broken directive.
export function colorSelectionProblem(
  selectionMarkdown: string,
): ColorSelectionProblem | null {
  const trimmed = selectionMarkdown.trim();
  if (/\n\s*\n/.test(trimmed)) return "blocks";
  if (hasUnbalancedBrackets(trimmed)) return "brackets";
  return null;
}

// The editor inserts a directive in place of the selection, so any selected
// Markdown becomes the directive's content instead of being discarded. Text
// colour always needs an existing selection; inserting a placeholder at a bare
// caret looks like an unexplained new block.
export function buildColorDirective(
  selectionMarkdown: string,
  color: string,
): string | null {
  const normalized = normalizeHexColor(color);
  if (!normalized) return null;
  const content = selectionMarkdown.trim();
  if (!content) return null;
  if (colorSelectionProblem(content)) return null;
  return `:color[${content}]{color="${normalized}"}`;
}

export function buildCenterDirective(
  selectionMarkdown: string,
  fallback: string,
): string {
  const content = selectionMarkdown.trim() || fallback;
  const innerFences = content.match(/^:{3,}/gm) ?? [];
  const longestFence = innerFences.reduce(
    (longest, fence) => Math.max(longest, fence.length),
    2,
  );
  const fence = ":".repeat(longestFence + 1);
  return `\n${fence}center\n${content}\n${fence}\n`;
}
