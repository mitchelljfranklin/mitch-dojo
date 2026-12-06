"use client";

import { useRef, type RefObject } from "react";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  ButtonWithTooltip,
  CodeToggle,
  CreateLink,
  DialogButton,
  DiffSourceToggleWrapper,
  GenericDirectiveEditor,
  HighlightToggle,
  InsertAdmonition,
  InsertCodeBlock,
  InsertImage,
  InsertTable,
  InsertThematicBreak,
  ListsToggle,
  NestedLexicalEditor,
  Separator,
  StrikeThroughSupSubToggles,
  UndoRedo,
  type DirectiveDescriptor,
  type DirectiveEditorProps,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import type { TextDirective } from "mdast-util-directive";
import { AlignCenter, Baseline } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  buildCenterDirective,
  buildColorDirective,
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

// Selection is captured before the toolbar steals focus, then inserted in place
// so highlighting existing text wraps it instead of replacing it.
export function LearningToolbar({
  editorRef,
}: {
  editorRef: RefObject<MDXEditorMethods | null>;
}) {
  const translate = useTranslations("AdminLearning");
  const selectionRef = useRef("");

  const captureSelection = () => {
    selectionRef.current = editorRef.current?.getSelectionMarkdown() ?? "";
  };

  const insertCenter = () => {
    const selection = selectionRef.current;
    selectionRef.current = "";
    editorRef.current?.focus(() => {
      editorRef.current?.insertMarkdown(
        buildCenterDirective(selection, translate("form.centerPlaceholder")),
      );
    });
  };

  const insertColor = (value: string) => {
    const directive = buildColorDirective(
      selectionRef.current,
      value,
      translate("form.colorPlaceholder"),
    );
    selectionRef.current = "";
    if (!directive) return;
    editorRef.current?.focus(() => {
      editorRef.current?.insertMarkdown(directive);
    });
  };

  return (
    <DiffSourceToggleWrapper>
      <UndoRedo />
      <Separator />
      <BoldItalicUnderlineToggles />
      <CodeToggle />
      <HighlightToggle />
      <ButtonWithTooltip
        title={translate("form.centerBlock")}
        onMouseDownCapture={captureSelection}
        onClick={(event) => {
          event.preventDefault();
          insertCenter();
        }}
      >
        <AlignCenter aria-hidden="true" />
      </ButtonWithTooltip>
      <span className="contents" onMouseDownCapture={captureSelection}>
        <DialogButton
          tooltipTitle={translate("form.textColor")}
          buttonContent={<Baseline aria-hidden="true" />}
          dialogInputPlaceholder="#c81e1e"
          submitButtonTitle={translate("form.applyColor")}
          autocompleteSuggestions={COLOR_SUGGESTIONS}
          onSubmit={insertColor}
        />
      </span>
      <Separator />
      <StrikeThroughSupSubToggles />
      <Separator />
      <ListsToggle />
      <Separator />
      <BlockTypeSelect />
      <Separator />
      <CreateLink />
      <InsertImage />
      <Separator />
      <InsertTable />
      <InsertThematicBreak />
      <Separator />
      <InsertCodeBlock />
      <InsertAdmonition />
    </DiffSourceToggleWrapper>
  );
}
