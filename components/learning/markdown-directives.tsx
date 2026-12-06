"use client";

import type { RefObject } from "react";
import {
  ButtonWithTooltip,
  DialogButton,
  GenericDirectiveEditor,
  KitchenSinkToolbar,
  NestedLexicalEditor,
  type DirectiveDescriptor,
  type DirectiveEditorProps,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import type { TextDirective } from "mdast-util-directive";
import { useTranslations } from "next-intl";

import {
  normalizeHexColor,
  readDirectiveColor,
} from "@/lib/learning/directives";

function ColorDirectiveEditor({
  mdastNode,
}: DirectiveEditorProps<TextDirective>) {
  const color = readDirectiveColor(
    mdastNode.attributes as Record<string, unknown> | undefined,
  );
  return (
    <span style={color ? { color } : undefined}>
      <NestedLexicalEditor<TextDirective>
        getContent={(node) => node.children as TextDirective["children"]}
        getUpdatedMdastNode={(node, children) => ({
          ...node,
          children: children as TextDirective["children"],
        })}
      />
    </span>
  );
}

export const CenterDirectiveDescriptor: DirectiveDescriptor = {
  name: "center",
  type: "containerDirective",
  testNode: (node) => node.name === "center",
  attributes: [],
  hasChildren: true,
  Editor: GenericDirectiveEditor,
};

export const ColorDirectiveDescriptor: DirectiveDescriptor<TextDirective> = {
  name: "color",
  type: "textDirective",
  testNode: (node) => node.name === "color",
  attributes: ["color"],
  hasChildren: true,
  Editor: ColorDirectiveEditor,
};

const COLOR_SUGGESTIONS = [
  "#c81e1e",
  "#1d4ed8",
  "#15803d",
  "#b45309",
  "#7e22ce",
  "#334155",
];

// KitchenSinkToolbar plus the layout directives. The buttons insert a small
// template at the cursor; authors replace the placeholder text in place.
export function LearningToolbar({
  editorRef,
}: {
  editorRef: RefObject<MDXEditorMethods | null>;
}) {
  const translate = useTranslations("AdminLearning");
  return (
    <>
      <KitchenSinkToolbar />
      <ButtonWithTooltip
        title={translate("form.centerBlock")}
        onClick={(event) => {
          event.preventDefault();
          editorRef.current?.focus(() => {
            editorRef.current?.insertMarkdown(
              `\n:::center\n${translate("form.centerPlaceholder")}\n:::\n`,
            );
          });
        }}
      >
        C
      </ButtonWithTooltip>
      <DialogButton
        tooltipTitle={translate("form.textColor")}
        buttonContent="A"
        dialogInputPlaceholder="#c81e1e"
        submitButtonTitle={translate("form.applyColor")}
        autocompleteSuggestions={COLOR_SUGGESTIONS}
        onSubmit={(value) => {
          const color = normalizeHexColor(value);
          if (!color) return;
          editorRef.current?.focus(() => {
            editorRef.current?.insertMarkdown(
              `:color[${translate("form.colorPlaceholder")}]{color="${color}"}`,
            );
          });
        }}
      />
    </>
  );
}
