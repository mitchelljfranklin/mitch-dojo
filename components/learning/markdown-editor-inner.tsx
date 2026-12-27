"use client";

import { useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  AdmonitionDirectiveDescriptor,
  MDXEditor,
  codeBlockPlugin,
  diffSourcePlugin,
  directivesPlugin,
  headingsPlugin,
  imagePlugin,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  type MDXEditorMethods,
} from "@mdxeditor/editor";

import {
  CenterDirectiveDescriptor,
  ColorDirectiveDescriptor,
  LearningToolbar,
} from "@/components/learning/markdown-directives";

import "@mdxeditor/editor/style.css";

export default function MarkdownEditorInner({
  pageId,
  markdown,
  onChange,
  ariaLabel,
  ariaDescribedBy,
}: {
  pageId: string;
  markdown: string;
  onChange: (markdown: string) => void;
  ariaLabel?: string;
  ariaDescribedBy?: string;
}) {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const editorRef = useRef<MDXEditorMethods>(null);
  // Diff mode compares against the page as it was when the editor opened.
  const [initialMarkdown] = useState(markdown.trim());

  const plugins = useMemo(
    () => [
      toolbarPlugin({
        toolbarContents: () => <LearningToolbar editorRef={editorRef} />,
      }),
      headingsPlugin({ allowedHeadingLevels: [1, 2, 3] }),
      listsPlugin(),
      quotePlugin(),
      thematicBreakPlugin(),
      linkPlugin(),
      linkDialogPlugin(),
      imagePlugin({
        imageUploadHandler: async (file: File) => {
          const body = new FormData();
          body.append("pageId", pageId);
          body.append("file", file);
          const response = await fetch("/api/learning/uploads", {
            method: "POST",
            body,
          });
          if (!response.ok) {
            throw new Error("Upload failed");
          }
          const payload = (await response.json()) as { url?: string };
          if (!payload.url) throw new Error("Upload failed");
          return payload.url;
        },
      }),
      tablePlugin(),
      codeBlockPlugin({ defaultCodeBlockLanguage: "txt" }),
      directivesPlugin({
        directiveDescriptors: [
          AdmonitionDirectiveDescriptor,
          CenterDirectiveDescriptor,
          ColorDirectiveDescriptor,
        ],
      }),
      markdownShortcutPlugin(),
      diffSourcePlugin({ diffMarkdown: initialMarkdown }),
    ],
    [pageId, initialMarkdown],
  );

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      className={
        dark
          ? "learning-editor dark-theme dark-editor rounded-md border"
          : "learning-editor rounded-md border"
      }
    >
      <MDXEditor
        ref={editorRef}
        contentEditableClassName="min-h-64"
        markdown={markdown}
        onChange={onChange}
        plugins={plugins}
      />
    </div>
  );
}
