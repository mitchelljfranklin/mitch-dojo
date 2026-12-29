export type SearchableLearningPage = {
  id: string;
  title: string;
  menuLabel?: string | null;
  summary: string | null;
  slug: string;
  isHome: boolean;
  bodyMarkdown: string;
};

export type LearningSearchResult = {
  id: string;
  title: string;
  slug: string;
  isHome: boolean;
  excerpt: string;
};

function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function plainText(markdown: string): string {
  return markdown
    .replace(/(```|~~~)[\s\S]*?\1/g, " ")
    .replace(/^:::[a-z0-9-]+.*$/gim, " ")
    .replace(/^:::\s*$/gim, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/:[a-z]+\[([^\]]+)\](?:\{[^}]*\})?/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_`~|:-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function excerptFor(text: string, query: string): string {
  if (!text) return "";
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);
  const start = index >= 0 ? Math.max(0, index - 60) : 0;
  const end = Math.min(text.length, start + 180);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

export function searchLearningContent(
  pages: readonly SearchableLearningPage[],
  rawQuery: string,
): LearningSearchResult[] {
  const query = normalizeSearchText(rawQuery);
  if (!query) return [];
  const results: LearningSearchResult[] = [];
  for (const page of pages) {
    const plainBody = plainText(page.bodyMarkdown);
    const normalizedBody = normalizeSearchText(plainBody);
    const normalizedMetadata = normalizeSearchText(
      [page.title, page.menuLabel ?? "", page.summary ?? ""].join(" "),
    );
    if (
      !normalizedMetadata.includes(query) &&
      !normalizedBody.includes(query)
    ) {
      continue;
    }
    const bodyMatch = normalizedBody.includes(query);
    results.push({
      id: page.id,
      title: page.title,
      slug: page.slug,
      isHome: page.isHome,
      excerpt: excerptFor(
        bodyMatch ? plainBody : (page.summary ?? plainBody),
        rawQuery.trim(),
      ),
    });
  }
  return results;
}
