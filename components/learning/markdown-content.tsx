import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import { highlightMarkFromMarkdown } from "mdast-util-highlight-mark";
import { highlightMark } from "micromark-extension-highlight-mark";
import type { Heading, Link, Paragraph, Root } from "mdast";
import type { ContainerDirective, TextDirective } from "mdast-util-directive";
import type { Processor } from "unified";
import { visit } from "unist-util-visit";
import { toString as mdastToString } from "mdast-util-to-string";

import { LearningVideo } from "@/components/learning/learning-video";
import {
  normalizeHexColor,
  readDirectiveColor,
} from "@/lib/learning/directives";
import { parseYouTubeVideoId } from "@/lib/learning/video";
import { uniqueHeadingId } from "@/lib/learning/toc";

const CALLOUTS = new Set(["note", "tip", "info", "caution", "danger"]);

function headingText(node: Heading): string {
  return mdastToString(node).replace(/\s+/g, " ").trim();
}

function remarkHeadingIds() {
  return (tree: Root) => {
    const seen = new Map<string, number>();
    visit(tree, "heading", (node) => {
      const heading = node as Heading;
      if (heading.depth !== 2 && heading.depth !== 3) return;
      const text = headingText(heading);
      if (!text) return;
      const id = uniqueHeadingId(text, seen);
      const properties = {
        ...(heading.data?.hProperties ?? {}),
        id,
      };
      heading.data = { ...heading.data, hProperties: properties };
    });
  };
}

// remark plugins receive an attacher; passing the transformer itself would run
// it during freeze and crash. Keep this as a factory.
function remarkCallouts() {
  return (tree: Root) => {
    visit(tree, "containerDirective", (node) => {
      const directive = node as ContainerDirective;
      if (!CALLOUTS.has(directive.name)) return;
      const data = directive.data ?? (directive.data = {});
      data.hName = "aside";
      data.hProperties = { "data-callout": directive.name };
    });
  };
}

// MDXEditor stores the highlight button as `==text==`; wire the same syntax
// into the read-only renderer so published pages show the highlight instead of
// the markers.
function remarkHighlightMark(this: Processor) {
  const data = this.data() as Record<string, unknown>;
  if (data.mitchDojoHighlightMark) return;
  data.mitchDojoHighlightMark = true;
  const micromarkExtensions =
    (data.micromarkExtensions as unknown[] | undefined) ?? [];
  micromarkExtensions.push(highlightMark());
  data.micromarkExtensions = micromarkExtensions;

  const fromMarkdownExtensions =
    (data.fromMarkdownExtensions as unknown[] | undefined) ?? [];
  fromMarkdownExtensions.push(highlightMarkFromMarkdown);
  data.fromMarkdownExtensions = fromMarkdownExtensions;
}

// A paragraph containing only a YouTube link becomes an embed, so staff can
// place videos anywhere in the body (and add more than one). The link itself
// is not rendered.
function remarkYouTubeEmbeds() {
  return (tree: Root) => {
    visit(tree, "paragraph", (node: Paragraph) => {
      if (node.children.length !== 1) return;
      const child = node.children[0] as Link;
      if (child.type !== "link") return;
      const videoId = parseYouTubeVideoId(child.url);
      if (!videoId) return;
      node.data = {
        hName: "div",
        hProperties: { "data-learning-video": videoId },
      } as Paragraph["data"];
      node.children = [];
    });
  };
}

// :::center blocks and :color[text]{#hex} inline spans. The colour is read from
// either the id shorthand or an explicit color attribute and validated before
// it reaches a style attribute.
function remarkLayoutDirectives() {
  return (tree: Root) => {
    visit(tree, (node) => {
      if (node.type !== "highlight") return;
      node.data = { ...node.data, hName: "mark" };
    });
    visit(tree, "containerDirective", (node) => {
      const directive = node as ContainerDirective;
      if (directive.name !== "center") return;
      directive.data = {
        hName: "div",
        hProperties: { "data-align": "center" },
      };
    });
    visit(tree, "textDirective", (node) => {
      const directive = node as TextDirective;
      if (directive.name !== "color") return;
      const color = readDirectiveColor(
        directive.attributes as Record<string, unknown> | undefined,
      );
      if (!color) return;
      directive.data = {
        hName: "span",
        hProperties: { "data-color": color },
      };
    });
  };
}

// Raw HTML is only needed for the image markup MDXEditor emits (it stores
// width/height as HTML). Sanitize every tag/attribute; the custom img mapping
// additionally drops any source that is not an authenticated learning asset.
const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "aside", "mark", "u"],
  attributes: {
    ...defaultSchema.attributes,
    aside: [...(defaultSchema.attributes?.aside ?? []), "data*"],
    div: [...(defaultSchema.attributes?.div ?? []), "data*"],
    span: [...(defaultSchema.attributes?.span ?? []), "data*"],
    h2: [...(defaultSchema.attributes?.h2 ?? []), "id"],
    h3: [...(defaultSchema.attributes?.h3 ?? []), "id"],
    img: ["src", "alt", "title", "width", "height"],
  },
};

const CALLOUT_CLASSES: Record<string, string> = {
  note: "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-100",
  tip: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100",
  info: "border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100",
  caution:
    "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
  danger:
    "border-red-200 bg-red-50 text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100",
};

const components: Components = {
  aside: ({ node, children, ...props }) => {
    const callout = String(
      node?.properties?.["data-callout"] ??
        node?.properties?.["dataCallout"] ??
        "note",
    );
    return (
      <aside
        role="note"
        className={`my-4 rounded-md border border-s-4 p-3 ps-4 text-sm ${CALLOUT_CLASSES[callout] ?? CALLOUT_CLASSES.note}`}
        {...props}
      >
        {children}
      </aside>
    );
  },
  div: ({ node, children, ...props }) => {
    const videoId =
      node?.properties?.["data-learning-video"] ??
      node?.properties?.["dataLearningVideo"];
    if (typeof videoId === "string" && videoId) {
      return <LearningVideo videoId={videoId} title="Video" />;
    }
    const align =
      node?.properties?.["data-align"] ?? node?.properties?.["dataAlign"];
    if (align === "center") {
      return (
        <div className="learning-center text-center" {...props}>
          {children}
        </div>
      );
    }
    return <div {...props}>{children}</div>;
  },
  h2: ({ node: _node, ...props }) => <h2 {...props} />,
  h3: ({ node: _node, ...props }) => <h3 {...props} />,
  mark: ({ children }) => (
    <mark
      className="rounded-sm px-0.5"
      style={{
        backgroundColor: "var(--highlight)",
        color: "var(--highlight-foreground)",
      }}
    >
      {children}
    </mark>
  ),
  span: ({ node, children, ...props }) => {
    const rawColor =
      node?.properties?.["data-color"] ?? node?.properties?.["dataColor"];
    const color = normalizeHexColor(rawColor);
    if (!color) {
      return <span {...props}>{children}</span>;
    }
    return (
      <span {...props} style={{ color }}>
        {children}
      </span>
    );
  },
  img: ({ src, alt, width, height }) => {
    // Only page-scoped, authenticated assets render. External image URLs are
    // dropped so a page cannot leak a learner's IP to a third party.
    const url = typeof src === "string" ? src : "";
    if (!url.startsWith("/api/learning/assets/")) return null;
    return (
      // Authenticated asset URLs; next/image cannot be used for these.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={alt ?? ""}
        width={typeof width === "number" ? width : undefined}
        height={typeof height === "number" ? height : undefined}
        className="my-3 h-auto max-w-full"
      />
    );
  },
  a: ({ node: _node, href, children, ...props }) => {
    const external = href?.startsWith("http");
    return (
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
        {...props}
      >
        {children}
      </a>
    );
  },
};

export function MarkdownContent({ markdown }: { markdown: string }) {
  return (
    <div className="prose prose-sm dark:prose-invert max-w-none">
      <ReactMarkdown
        remarkPlugins={[
          remarkHighlightMark,
          remarkGfm,
          remarkDirective,
          remarkHeadingIds,
          remarkCallouts,
          remarkLayoutDirectives,
          remarkYouTubeEmbeds,
        ]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
        components={components}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
