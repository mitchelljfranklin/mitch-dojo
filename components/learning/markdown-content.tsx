import ReactMarkdown, { type Components } from "react-markdown";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import type { Root } from "mdast";
import type { ContainerDirective } from "mdast-util-directive";
import { visit } from "unist-util-visit";

const CALLOUTS = new Set(["note", "tip", "info", "caution", "danger"]);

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
    const callout = String(node?.properties?.["data-callout"] ?? "note");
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
  img: ({ src, alt }) => {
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
        className="my-3 max-w-full rounded-md border"
      />
    );
  },
  a: ({ href, children, ...props }) => {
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
        remarkPlugins={[remarkGfm, remarkDirective, remarkCallouts]}
        components={components}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
