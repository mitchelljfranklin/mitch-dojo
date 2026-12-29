import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";
import type { Heading, Root } from "mdast";
import type { Processor } from "unified";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import { highlightMark } from "micromark-extension-highlight-mark";
import { highlightMarkFromMarkdown } from "mdast-util-highlight-mark";

export type LearningHeading = {
  id: string;
  level: 2 | 3;
  text: string;
};

export const TOC_MIN_HEADINGS = 2;
export const TOC_MIN_READ_MINUTES = 4;

// rehype-sanitize prefixes every id/name with "user-content-" to prevent DOM
// clobbering; TOC links must target the sanitized DOM id.
export function learningHeadingAnchorId(id: string): string {
  return `user-content-${id}`;
}

export function slugifyHeading(text: string): string {
  const base = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || "section";
}

export function uniqueHeadingId(
  text: string,
  seen: Map<string, number>,
): string {
  const base = slugifyHeading(text);
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function remarkHighlightMark(this: Processor) {
  const data = this.data() as Record<string, unknown>;
  if (data.learningHeadingHighlightMark) return;
  data.learningHeadingHighlightMark = true;
  const micromarkExtensions =
    (data.micromarkExtensions as unknown[] | undefined) ?? [];
  micromarkExtensions.push(highlightMark());
  data.micromarkExtensions = micromarkExtensions;
  const fromMarkdownExtensions =
    (data.fromMarkdownExtensions as unknown[] | undefined) ?? [];
  fromMarkdownExtensions.push(highlightMarkFromMarkdown);
  data.fromMarkdownExtensions = fromMarkdownExtensions;
}

const headingProcessor = unified()
  .use(remarkParse)
  .use(remarkHighlightMark)
  .use(remarkGfm)
  .use(remarkDirective);

export function extractLearningHeadings(markdown: string): LearningHeading[] {
  const tree = headingProcessor.runSync(
    headingProcessor.parse(markdown),
  ) as Root;
  const headings: LearningHeading[] = [];
  const seen = new Map<string, number>();
  visit(tree, "heading", (node) => {
    const heading = node as Heading;
    if (heading.depth !== 2 && heading.depth !== 3) return;
    const text = toString(heading).replace(/\s+/g, " ").trim();
    if (!text) return;
    headings.push({
      id: uniqueHeadingId(text, seen),
      level: heading.depth,
      text,
    });
  });
  return headings;
}

export function shouldShowLearningToc(
  headings: readonly LearningHeading[],
  readMinutes: number,
): boolean {
  return (
    headings.length >= TOC_MIN_HEADINGS && readMinutes >= TOC_MIN_READ_MINUTES
  );
}
