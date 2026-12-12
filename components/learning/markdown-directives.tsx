"use client";

import { useRef, useState, type RefObject } from "react";
import {
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  Button as EditorToolbarButton,
  ButtonWithTooltip,
  ChangeAdmonitionType,
  CodeToggle,
  ConditionalContents,
  CreateLink,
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

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
    <span
      className="learning-color-directive"
      style={color ? { color } : undefined}
    >
      <NestedLexicalEditor<TextDirective>
        getContent={(node) => node.children as TextDirective["children"]}
        getUpdatedMdastNode={(node, children) => ({
          ...node,
          children: children as TextDirective["children"],
        })}
        contentEditableProps={{ className: "learning-color-content" }}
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
  "#000000",
  "#334155",
  "#71717a",
  "#ffffff",
  "#c81e1e",
  "#ea580c",
  "#b45309",
  "#15803d",
  "#0f766e",
  "#1d4ed8",
  "#6d28d9",
  "#be185d",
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
  const [colorOpen, setColorOpen] = useState(false);
  const [customColor, setCustomColor] = useState("");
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

  const insertColor = (value: string): boolean => {
    const selection = selectionRef.current;
    if (!selection.trim()) {
      toast.info(translate("form.colorSelectionEmpty"));
      return false;
    }
    const problem = colorSelectionProblem(selection);
    if (problem === "blocks") {
      toast.error(translate("form.colorSelectionBlock"));
      return false;
    }
    if (problem === "brackets") {
      toast.error(translate("form.colorSelectionBrackets"));
      return false;
    }
    const directive = buildColorDirective(selection, value);
    if (!directive) {
      toast.error(translate("form.colorInvalid"));
      return false;
    }
    selectionRef.current = "";
    editorRef.current?.focus(() => {
      editorRef.current?.insertMarkdown(directive);
    });
    return true;
  };

  const applyColor = (value: string) => {
    if (!insertColor(value)) return;
    setColorOpen(false);
    setCustomColor("");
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
          <Popover
            open={colorOpen}
            onOpenChange={(open) => {
              setColorOpen(open);
              if (!open) setCustomColor("");
            }}
          >
            <PopoverTrigger asChild>
              <EditorToolbarButton
                type="button"
                aria-label={translate("form.textColor")}
                title={translate("form.textColor")}
                onPointerDownCapture={captureSelection}
                onFocusCapture={captureSelection}
              >
                <Baseline aria-hidden="true" />
              </EditorToolbarButton>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 space-y-3 p-3">
              <div className="grid grid-cols-6 gap-2">
                {COLOR_SUGGESTIONS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={color}
                    title={color}
                    className="border-border focus-visible:ring-ring size-7 rounded-md border transition hover:scale-110 focus-visible:ring-2 focus-visible:outline-none"
                    style={{ backgroundColor: color }}
                    onClick={() => applyColor(color)}
                  />
                ))}
              </div>
              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  applyColor(customColor);
                }}
              >
                <Input
                  aria-label={translate("form.textColor")}
                  value={customColor}
                  onChange={(event) => setCustomColor(event.target.value)}
                  placeholder="#c81e1e"
                  maxLength={7}
                  className="h-8"
                />
                <Button type="submit" size="sm">
                  {translate("form.applyColor")}
                </Button>
              </form>
            </PopoverContent>
          </Popover>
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
