"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";

const Editor = dynamic(() => import("./markdown-editor-inner"), {
  ssr: false,
});

export type MarkdownEditorProps = {
  pageId: string;
  name: string;
  defaultValue: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  onChange?: (markdown: string) => void;
};

export function MarkdownEditor({
  pageId,
  name,
  defaultValue,
  ariaLabel,
  ariaDescribedBy,
  onChange,
}: MarkdownEditorProps) {
  const [markdown, setMarkdown] = useState(defaultValue);
  const markdownRef = useRef(defaultValue);
  return (
    <>
      <input
        type="hidden"
        name={name}
        value={markdown}
        data-learning-body-markdown=""
      />
      <Editor
        pageId={pageId}
        markdown={markdown}
        onChange={(nextMarkdown) => {
          if (nextMarkdown === markdownRef.current) return;
          markdownRef.current = nextMarkdown;
          setMarkdown(nextMarkdown);
          onChange?.(nextMarkdown);
        }}
        ariaLabel={ariaLabel}
        ariaDescribedBy={ariaDescribedBy}
      />
    </>
  );
}
