import {
  Activity,
  CircleCheck,
  Info,
  Plus,
  TriangleAlert,
  Users,
} from "lucide-react";

import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { ProgressBar } from "@/components/progress-bar";
import { SectionCard } from "@/components/section-card";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = { title: "Style guide" };

const COLOURS = [
  {
    name: "primary-text",
    swatch: "var(--primary-text)",
    token: "text-primary-text",
  },
  {
    name: "success-text",
    swatch: "var(--success-text)",
    token: "text-success-text",
  },
  {
    name: "warning-text",
    swatch: "var(--warning-text)",
    token: "text-warning-text",
  },
  {
    name: "destructive-text",
    swatch: "var(--destructive-text)",
    token: "text-destructive-text",
  },
  {
    name: "rag-green",
    swatch: "var(--rag-green)",
    token: "bg-[var(--rag-green)]",
  },
  {
    name: "rag-amber",
    swatch: "var(--rag-amber)",
    token: "bg-[var(--rag-amber)]",
  },
  { name: "rag-red", swatch: "var(--rag-red)", token: "bg-[var(--rag-red)]" },
  { name: "info", swatch: "var(--info)", token: "bg-[var(--info)]" },
];

export default function StyleGuidePage() {
  return (
    <main
      id="main-content"
      className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6"
    >
      <div className="flex items-center justify-end">
        <ThemeToggle />
      </div>

      <PageHeader
        icon={Activity}
        title="Style guide"
        description="Design-token and composite reference for shared shadcn/ui primitives (light & dark)."
        actions={
          <Button size="sm">
            <Plus className="size-4" aria-hidden="true" />
            Example action
          </Button>
        }
      />

      <SectionCard
        title="Foundations"
        description="Semantic and RAG colour tokens."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLOURS.map((colour) => (
            <div key={colour.name} className="flex items-center gap-3">
              <span
                className="border-border size-8 shrink-0 rounded-lg border"
                style={{ backgroundColor: colour.swatch }}
              />
              <div className="min-w-0">
                <p className="font-subtext tracking-label text-xs font-bold uppercase">
                  {colour.name}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {colour.token}
                </p>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Buttons and badges"
        description="Variants extend one primitive via tokens."
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button>Default</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge>Active</Badge>
          <Badge variant="secondary">Metadata</Badge>
          <Badge variant="outline">Trial</Badge>
          <Badge variant="destructive">Overdue</Badge>
          <span className="bg-success/10 text-success-text inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold">
            <CircleCheck className="mr-1 size-3.5" aria-hidden="true" />
            Present
          </span>
        </div>
      </SectionCard>

      <SectionCard
        title="Stat cards"
        description="Summary value, label, note, tone and icon."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Active students"
            value={128}
            tone="accent"
            icon={<Users className="size-4" aria-hidden="true" />}
            note="+6 this month"
          />
          <StatCard
            label="Attendance rate"
            value={0.92}
            format="percent"
            tone="success"
            note="This week"
          />
          <StatCard
            label="Overdue invoices"
            value={3}
            tone="danger"
            note="Needs attention"
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Progress and status"
        description="Semantic and RAG progress tracks paired with values."
      >
        <div className="flex max-w-xl flex-col gap-4">
          <div>
            <ProgressBar value={72} tone="success" label="Attendance 72%" />
            <p className="text-muted-foreground mt-1 text-xs">Attendance 72%</p>
          </div>
          <div>
            <ProgressBar value={45} tone="warning" label="Overdue 45%" />
            <p className="text-muted-foreground mt-1 text-xs">Overdue 45%</p>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Info callouts"
        description="Definition, explanation and warning notes."
      >
        <div className="flex max-w-xl flex-col gap-3">
          <InfoCallout tone="info">
            A definition or explanation note for operators.
          </InfoCallout>
          <InfoCallout tone="warning">
            <span className="font-semibold">Warning:</span> attention note for a
            destructive step.
          </InfoCallout>
          <InfoCallout tone="neutral">
            Neutral metadata note without semantic tint.
          </InfoCallout>
        </div>
      </SectionCard>

      <SectionCard
        title="Table frame"
        description="Bordered scrollable table inside a card shell."
      >
        <DataTableShell title="Example table" description="Roster preview.">
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>Ada Lovelace</TableCell>
                  <TableCell>
                    <Badge variant="secondary">Active</Badge>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </TableFrame>
        </DataTableShell>
      </SectionCard>

      <SectionCard
        title="Empty state"
        description="Icon tile with a next step."
      >
        <EmptyState
          icon="students"
          title="No students yet"
          description="Add your first student to start tracking attendance and progress."
          compact
          action={
            <Button size="sm">
              <Plus className="size-4" aria-hidden="true" />
              New student
            </Button>
          }
        />
      </SectionCard>

      <div className="text-muted-foreground flex flex-wrap gap-2 text-sm">
        <span className="inline-flex items-center gap-1">
          <Info className="size-4" aria-hidden="true" /> English-only developer
          showcase.
        </span>
        <span className="inline-flex items-center gap-1">
          <TriangleAlert className="size-4" aria-hidden="true" /> Status and RAG
          colours are not branding controls.
        </span>
      </div>
    </main>
  );
}
