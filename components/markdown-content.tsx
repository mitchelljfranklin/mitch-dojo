import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/utils";

const components: Components = {
  a: ({ node: _node, href, children, ...props }) => {
    const external = href?.startsWith("http");
    return (
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
        className="text-primary-text underline-offset-4 hover:underline"
        {...props}
      >
        {children}
      </a>
    );
  },
  h1: ({ children }) => (
    <h2 className="text-xl font-semibold tracking-tight">{children}</h2>
  ),
  h2: ({ children }) => (
    <h3 className="text-lg font-semibold tracking-tight">{children}</h3>
  ),
  h3: ({ children }) => (
    <h4 className="text-base font-semibold tracking-tight">{children}</h4>
  ),
  ul: ({ children }) => (
    <ul className="list-disc space-y-1 ps-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal space-y-1 ps-5">{children}</ol>
  ),
  code: ({ children }) => (
    <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="bg-muted overflow-x-auto rounded-xl p-3 text-sm">
      {children}
    </pre>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-muted-foreground/30 text-muted-foreground border-s-2 ps-3">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="text-muted-foreground border-b px-3 py-2 text-start font-semibold">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b px-3 py-2 align-top">{children}</td>
  ),
};

export function MarkdownContent({
  markdown,
  className,
}: {
  markdown: string;
  className?: string;
}) {
  return (
    <div
      dir="auto"
      className={cn(
        "prose prose-sm dark:prose-invert max-w-none break-words",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
