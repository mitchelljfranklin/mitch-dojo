"use client";

import { Search } from "lucide-react";

import { GlobalCreateMenu } from "@/components/global-create-menu";
import { ImportWizard } from "@/components/import-wizard";
import { SectionCard } from "@/components/section-card";
import { Input } from "@/components/ui/input";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import type {
  ImportCommitState,
  ImportPreviewState,
} from "@/lib/imports/review";

const SAMPLE_CSV = {
  filename: "students-template.csv",
  content:
    "FirstName,LastName,Email,Status\nJane,Doe,jane@example.com,ACTIVE\n",
};

async function previewSampleImport(
  _state: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Choose a CSV file first." };
  }
  return {
    ok: true,
    preview: {
      total: 3,
      valid: 2,
      errors: 1,
      duplicates: 0,
      errorMessages: ["Row 4: Status is not valid."],
      rows: [
        {
          rowNumber: 2,
          label: "Jane Doe · jane@example.com",
          status: "valid",
          messages: [],
        },
        {
          rowNumber: 3,
          label: "Sam Lee · sam@example.com",
          status: "valid",
          messages: [],
        },
        {
          rowNumber: 4,
          label: "Alex Kim · alex@example.com",
          status: "error",
          messages: ["Status is not valid."],
        },
      ],
    },
  };
}

async function commitSampleImport(): Promise<ImportCommitState> {
  return {
    ok: true,
    message: "Imported students: 2",
    summary: {
      created: 2,
      skipped: 0,
      duplicates: 0,
      failed: 0,
      errors: [],
    },
  };
}

const PALETTE_SAMPLE_ITEMS = [
  { label: "New student", subtitle: "Create a student record" },
  { label: "Students", subtitle: "Manage students" },
  { label: "Attendance", subtitle: "Every session, past & upcoming" },
  { label: "Admin · General", subtitle: "Organization identity" },
];

export function StyleGuideFlowSamples() {
  return (
    <>
      <SectionCard
        title="Import wizard"
        description="Shared 3-step CSV flow (Upload CSV → Check preview → Import result) with a row-level validation preview, duplicate/error counts, template download and commit summary. The sample below validates locally without writing data."
      >
        <ImportWizard
          previewAction={previewSampleImport}
          commitAction={commitSampleImport}
          sampleCsv={SAMPLE_CSV}
          otherImports={[]}
        />
      </SectionCard>

      <SectionCard
        title="Global Create menu & command palette"
        description="The header Create menu and the Ctrl/⌘+K or ? command palette share one permission-filtered create-action source plus page and admin destinations. Single-key shortcuts S / C / P / I are ignored in editable fields, the rich-text editor, and open dialogs/sheets."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
              Header Create menu
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <GlobalCreateMenu permissions={[...ALL_PERMISSIONS]} />
              <span className="text-muted-foreground text-xs">
                New student (S) · New class (C) · Record payment (P) · Log
                incident (I)
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
              Command palette preview
            </p>
            <div className="bg-card overflow-hidden rounded-xl border shadow-sm">
              <div className="flex items-center gap-2 border-b px-3 py-2">
                <Search
                  aria-hidden="true"
                  className="text-muted-foreground size-4"
                />
                <Input
                  aria-label="Command palette preview"
                  placeholder="Search pages..."
                  className="h-8 border-none px-0 shadow-none focus-visible:ring-0"
                  readOnly
                />
              </div>
              <ul className="flex flex-col p-1 text-sm">
                {PALETTE_SAMPLE_ITEMS.map((item, index) => (
                  <li
                    key={item.label}
                    className={
                      index === 0
                        ? "bg-accent text-accent-foreground flex flex-col rounded-sm px-3 py-2"
                        : "flex flex-col rounded-sm px-3 py-2"
                    }
                  >
                    <span>{item.label}</span>
                    <span className="text-muted-foreground text-xs">
                      {item.subtitle}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 text-xs">
                <span>
                  <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono">
                    ↑↓
                  </kbd>{" "}
                  navigate ·{" "}
                  <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono">
                    ↵
                  </kbd>{" "}
                  open ·{" "}
                  <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono">
                    esc
                  </kbd>{" "}
                  close
                </span>
                <span>
                  <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono">
                    Ctrl/⌘+K
                  </kbd>{" "}
                  or{" "}
                  <kbd className="bg-muted rounded px-1.5 py-0.5 font-mono">
                    ?
                  </kbd>
                </span>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>
    </>
  );
}
