"use client";

import { useMemo } from "react";
import { useTheme } from "next-themes";
import {
  AdmonitionDirectiveDescriptor,
  MDXEditor,
  codeBlockPlugin,
  directivesPlugin,
  headingsPlugin,
  imagePlugin,
  KitchenSinkToolbar,
  linkDialogPlugin,
  linkPlugin,
  listsPlugin,
  markdownShortcutPlugin,
  quotePlugin,
  tablePlugin,
  thematicBreakPlugin,
  toolbarPlugin,
} from "@mdxeditor/editor";

import "@mdxeditor/editor/style.css";

export default function MarkdownEditorInner({
  pageId,
  markdown,
  onChange,
}: {
  pageId: string;
  markdown: string;
  onChange: (markdown: string) => void;
}) {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  const plugins = useMemo(
    () => [
      toolbarPlugin({ toolbarContents: () => <KitchenSinkToolbar /> }),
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
        directiveDescriptors: [AdmonitionDirectiveDescriptor],
      }),
      markdownShortcutPlugin(),
    ],
    [pageId],
  );

  return (
    <div
      className={
        dark
          ? "learning-editor dark-theme dark-editor rounded-md border"
          : "learning-editor rounded-md border"
      }
    >
      <MDXEditor
        contentEditableClassName="min-h-64"
        markdown={markdown}
        onChange={onChange}
        plugins={plugins}
      />
    </div>
  );
}
