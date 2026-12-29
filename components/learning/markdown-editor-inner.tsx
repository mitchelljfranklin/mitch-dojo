"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  const containerRef = useRef<HTMLDivElement>(null);
  const interactedRef = useRef(false);
  // Diff mode compares against the page as it was when the editor opened.
  const [initialMarkdown] = useState(markdown.trim());

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const markInteracted = () => {
      interactedRef.current = true;
    };
    // Capture on the wrapper catches events from MDXEditor's nested editors
    // (table cells, directives) without treating unrelated page clicks/typing
    // as an edit.
    const events = [
      "pointerdown",
      "click",
      "keydown",
      "beforeinput",
      "input",
      "paste",
      "cut",
      "drop",
      "compositionend",
      "touchstart",
    ];
    for (const eventName of events) {
      element.addEventListener(eventName, markInteracted, true);
    }
    return () => {
      for (const eventName of events) {
        element.removeEventListener(eventName, markInteracted, true);
      }
    };
  }, []);

  function handleChange(
    nextMarkdown: string,
    initialMarkdownNormalize: boolean,
  ) {
    // MDXEditor emits onChange while mounting/normalising the document; only
    // changes after a real user interaction should mark the form dirty.
    if (initialMarkdownNormalize || !interactedRef.current) return;
    onChange(nextMarkdown);
  }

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
      ref={containerRef}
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
        onChange={handleChange}
        plugins={plugins}
      />
    </div>
  );
}
