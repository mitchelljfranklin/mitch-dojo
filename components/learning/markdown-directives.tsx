"use client";

import { useRef, type RefObject } from "react";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  ButtonWithTooltip,
  ChangeAdmonitionType,
  CodeToggle,
  ConditionalContents,
  CreateLink,
  DialogButton,
  DiffSourceToggleWrapper,
  editorInFocus$,
  editorInTable$,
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
  useCellValue,
  type DirectiveDescriptor,
  type DirectiveEditorProps,
  type EditorInFocus,
  type MDXEditorMethods,
} from "@mdxeditor/editor";
import type { TextDirective } from "mdast-util-directive";
import { AlignCenter, Baseline } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import {
  buildCenterDirective,
  buildColorDirective,
  colorSelectionProblem,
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

const ADMONITION_NAMES = ["note", "tip", "danger", "info", "caution"];

function whenInAdmonition(editorInFocus: EditorInFocus | null): boolean {
  const node = editorInFocus?.rootNode;
  if (!node || node.getType() !== "directive") return false;
  const mdastNode = (
    node as unknown as { getMdastNode: () => { name?: string } }
  ).getMdastNode();
  return ADMONITION_NAMES.includes(mdastNode.name ?? "");
}

// Selection is captured before the toolbar steals focus, then inserted in place
// so colouring existing text wraps it instead of replacing it.
export function LearningToolbar({
  editorRef,
}: {
  editorRef: RefObject<MDXEditorMethods | null>;
}) {
  const translate = useTranslations("AdminLearning");
  const selectionRef = useRef("");
  const editorInTable = useCellValue(editorInTable$);
  const editorInFocus = useCellValue(editorInFocus$);
  const canUseLayoutDirectives =
    !editorInTable && editorInFocus?.editorType !== "codeblock";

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
    const selection = selectionRef.current;
    selectionRef.current = "";
    const problem = colorSelectionProblem(selection);
    if (problem === "blocks") {
      toast.error(translate("form.colorSelectionBlock"));
      return;
    }
    if (problem === "brackets") {
      toast.error(translate("form.colorSelectionBrackets"));
      return;
    }
    const directive = buildColorDirective(
      selection,
      value,
      translate("form.colorPlaceholder"),
    );
    if (!directive) {
      toast.error(translate("form.colorInvalid"));
      return;
    }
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
      {canUseLayoutDirectives ? (
        <>
          <ButtonWithTooltip
            title={translate("form.centerBlock")}
            onPointerDownCapture={captureSelection}
            onFocusCapture={captureSelection}
            onClick={(event) => {
              event.preventDefault();
              insertCenter();
            }}
          >
            <AlignCenter aria-hidden="true" />
          </ButtonWithTooltip>
          <span
            className="contents"
            onPointerDownCapture={captureSelection}
            onFocusCapture={captureSelection}
          >
            <DialogButton
              tooltipTitle={translate("form.textColor")}
              buttonContent={<Baseline aria-hidden="true" />}
              dialogInputPlaceholder="#c81e1e"
              submitButtonTitle={translate("form.applyColor")}
              autocompleteSuggestions={COLOR_SUGGESTIONS}
              onSubmit={insertColor}
            />
          </span>
        </>
      ) : null}
      <Separator />
      <StrikeThroughSupSubToggles />
      <Separator />
      <ListsToggle />
      <Separator />
      <ConditionalContents
        options={[
          {
            when: whenInAdmonition,
            contents: () => <ChangeAdmonitionType />,
          },
          { fallback: () => <BlockTypeSelect /> },
        ]}
      />
      <Separator />
      <CreateLink />
      <InsertImage />
      <Separator />
      <InsertTable />
      <InsertThematicBreak />
      <Separator />
      <InsertCodeBlock />
      <ConditionalContents
        options={[
          {
            when: (editorInFocus) => !whenInAdmonition(editorInFocus),
            contents: () => <InsertAdmonition />,
          },
        ]}
      />
    </DiffSourceToggleWrapper>
  );
}
