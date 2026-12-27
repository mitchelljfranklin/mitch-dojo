import {
  Activity,
  Building2,
  CircleCheck,
  Info,
  Plus,
  TriangleAlert,
  Users,
} from "lucide-react";

import { Breadcrumbs } from "@/components/breadcrumbs";
import { DataTableShell, TableFrame } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { InfoCallout } from "@/components/info-callout";
import { MarkdownContent } from "@/components/markdown-content";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { ProgressBar, StackedProgressBar } from "@/components/progress-bar";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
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

const RAG_RULES = [
  [
    "Risk indicators / severity accents",
    "Higher is worse",
    "Critical red · High amber · Low green",
  ],
  [
    "Score / compliance",
    "Higher is better",
    "High green · Medium amber · Low red",
  ],
  [
    "Coverage freshness",
    "Higher is better",
    "Assessed green · Stale amber · Never red",
  ],
  ["Unscored", "None", "Grey"],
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
        description="Semantic and RAG colour tokens, typography, radius and width frames."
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
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div>
            <p className="font-subtext tracking-label text-muted-foreground mb-1 text-xs font-bold uppercase">
              UI / sans
            </p>
            <p className="text-base">Poppins — headings, controls, body</p>
          </div>
          <div>
            <p className="font-subtext tracking-label text-muted-foreground mb-1 text-xs font-bold uppercase">
              Subtext
            </p>
            <p className="font-subtext text-base">
              Geist — labels, metadata, numbers
            </p>
          </div>
          <div>
            <p className="font-subtext tracking-label text-muted-foreground mb-1 text-xs font-bold uppercase">
              Mono
            </p>
            <p className="font-mono text-base">Geist Mono — codes, IDs</p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div>
            <p className="font-subtext tracking-label text-muted-foreground mb-1 text-xs font-bold uppercase">
              Page title
            </p>
            <p className="text-2xl font-semibold tracking-tight">
              Section title
            </p>
          </div>
          <div>
            <p className="font-subtext tracking-label text-muted-foreground mb-1 text-xs font-bold uppercase">
              Section / card title
            </p>
            <p className="text-base font-semibold">Card heading</p>
          </div>
          <div>
            <p className="font-subtext tracking-label text-muted-foreground mb-1 text-xs font-bold uppercase">
              Uppercase label
            </p>
            <p className="font-subtext tracking-label text-xs font-bold uppercase">
              Label
            </p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="border-border/60 rounded-xl border p-3 text-xs">
            constrained — 72rem
          </div>
          <div className="border-border/60 rounded-xl border p-3 text-xs">
            wide — 96rem
          </div>
          <div className="border-border/60 rounded-xl border p-3 text-xs">
            full — fluid
          </div>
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
            <CircleCheck className="me-1 size-3.5" aria-hidden="true" />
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
          <div>
            <StackedProgressBar
              label="RAG split"
              segments={[
                { value: 60, tone: "rag-green", label: "Green 60%" },
                { value: 25, tone: "rag-amber", label: "Amber 25%" },
                { value: 15, tone: "rag-red", label: "Red 15%" },
              ]}
            />
            <p className="text-muted-foreground mt-1 text-xs">
              Green 60% · Amber 25% · Red 15%
            </p>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Form controls"
        description="FormField wires labels, help text and errors below the control."
      >
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <FormField
            label="Student name"
            htmlFor="style-name"
            helpText="Help text sits below the control."
          >
            <Input id="style-name" placeholder="Ada Lovelace" />
          </FormField>
          <FormField label="Plan" htmlFor="style-plan">
            <Combobox
              name="style-plan"
              id="style-plan"
              placeholder="Choose a plan…"
              emptyText="No plans found."
              options={[
                { id: "adult", label: "Adult monthly" },
                { id: "kids", label: "Kids monthly" },
              ]}
            />
          </FormField>
          <FormField label="Guardian consent" htmlFor="style-consent">
            <Checkbox id="style-consent" />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard
        title="Links and markdown"
        description="Shared Link variants and safe MarkdownContent."
      >
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/style-guide">Default link</Link>
          <Link href="/style-guide" variant="muted">
            Muted link
          </Link>
        </div>
        <div className="mt-4">
          <MarkdownContent
            markdown={"**Bold**, *italic*, `code` and a [link](/style-guide)."}
          />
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

      <SettingsSection
        icon={Building2}
        title="SettingsSection"
        description="Tinted head band with icon, title, description and actions."
      >
        <p className="text-muted-foreground text-sm">
          Used for each settings group; inside it prefer TableFrame embedded and
          FilterBar embedded instead of nested cards.
        </p>
      </SettingsSection>

      <SectionCard
        title="Filter bars"
        description="FilterBar with FilterField labels and a trailing control."
      >
        <div className="flex flex-col gap-4">
          <FilterBar
            trailing={
              <Button size="sm" variant="outline">
                Trailing
              </Button>
            }
          >
            <FilterField label="Search" htmlFor="style-filter-search">
              <Input
                id="style-filter-search"
                placeholder="Name or email…"
                className="w-48"
              />
            </FilterField>
            <FilterField label="Status" htmlFor="style-filter-status">
              <Input
                id="style-filter-status"
                placeholder="Any status"
                className="w-36"
              />
            </FilterField>
          </FilterBar>
          <FilterSearchBar
            buttonLabel="Filters"
            search={
              <Input
                aria-label="Search"
                placeholder="Search students…"
                className="w-56"
              />
            }
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Loading skeleton"
        description="PageSkeleton presets for route loading.tsx files."
      >
        <PageSkeleton>
          <PageSkeleton.Header />
          <PageSkeleton.Filters />
          <PageSkeleton.Table height="h-32" />
        </PageSkeleton>
      </SectionCard>

      <SectionCard
        title="Breadcrumbs"
        description="Home link, chevrons and dir=auto for user-authored names."
      >
        <Breadcrumbs
          segments={[
            { label: "Students", href: "/students" },
            { label: "Ada Lovelace" },
          ]}
        />
      </SectionCard>

      <SectionCard
        title="Accessibility and RTL"
        description="Logical utilities mirror in right-to-left layouts."
      >
        <div dir="rtl" className="border-border/60 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="size-4" aria-hidden="true" />
              <span className="text-sm font-medium">عينة من اتجاه النص</span>
            </div>
            <Badge variant="secondary">RTL</Badge>
          </div>
          <div className="mt-3 flex max-w-sm flex-col gap-2 text-sm">
            <span>Logical spacing (ms/me/ps/pe) mirrors automatically.</span>
            <ProgressBar value={65} tone="accent" label="RTL progress 65%" />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Content and status rules"
        description="RAG is data; semantic tokens are workflow; neutral badges are metadata."
      >
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Context</TableHead>
                <TableHead>Direction</TableHead>
                <TableHead>Mapping</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {RAG_RULES.map(([context, direction, mapping]) => (
                <TableRow key={context}>
                  <TableCell>{context}</TableCell>
                  <TableCell>{direction}</TableCell>
                  <TableCell>{mapping}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableFrame>
        <ul className="text-muted-foreground mt-4 list-disc space-y-1 ps-5 text-sm">
          <li>Status is always a label plus tone, never colour alone.</li>
          <li>
            Do not use text-primary-text for text on a tint; use
            text-primary-text.
          </li>
          <li>Hide actions the user cannot perform; never grey them out.</li>
          <li>
            Pair every score or progress colour with a percentage or label.
          </li>
        </ul>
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
