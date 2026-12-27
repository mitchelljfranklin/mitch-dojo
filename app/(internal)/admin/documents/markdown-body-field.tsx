"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Eye, Pencil } from "lucide-react";

import { MarkdownContent } from "@/components/markdown-content";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type MarkdownBodyFieldProps = {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  rows?: number;
  hint?: ReactNode;
};

// Markdown textarea with an edit/preview switch. The textarea stays in the DOM
// while previewing so the form still submits its value.
export function MarkdownBodyField({
  id,
  name,
  label,
  defaultValue = "",
  rows = 10,
  hint,
}: MarkdownBodyFieldProps) {
  const translate = useTranslations("Common");
  const [mode, setMode] = useState<"edit" | "preview">("edit");
  const [value, setValue] = useState(defaultValue);

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={mode === "edit" ? "secondary" : "ghost"}
            aria-pressed={mode === "edit"}
            onClick={() => setMode("edit")}
          >
            <Pencil aria-hidden="true" className="size-4" />
            {translate("edit")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "preview" ? "secondary" : "ghost"}
            aria-pressed={mode === "preview"}
            onClick={() => setMode("preview")}
          >
            <Eye aria-hidden="true" className="size-4" />
            {translate("preview")}
          </Button>
        </div>
      </div>
      <Textarea
        id={id}
        name={name}
        rows={rows}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className={cn("font-mono text-xs", mode === "preview" && "hidden")}
      />
      {mode === "preview" ? (
        <MarkdownContent
          markdown={value}
          className="border-border/60 min-h-40 rounded-md border p-3"
        />
      ) : null}
      {hint}
    </div>
  );
}
