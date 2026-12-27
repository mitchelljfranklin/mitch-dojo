"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

const Editor = dynamic(() => import("./markdown-editor-inner"), {
  ssr: false,
});

export type MarkdownEditorProps = {
  pageId: string;
  name: string;
  defaultValue: string;
  ariaLabel?: string;
  ariaDescribedBy?: string;
};

export function MarkdownEditor({
  pageId,
  name,
  defaultValue,
  ariaLabel,
  ariaDescribedBy,
}: MarkdownEditorProps) {
  const [markdown, setMarkdown] = useState(defaultValue);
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
        onChange={setMarkdown}
        ariaLabel={ariaLabel}
        ariaDescribedBy={ariaDescribedBy}
      />
    </>
  );
}
