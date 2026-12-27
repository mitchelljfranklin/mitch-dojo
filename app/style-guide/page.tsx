import {
  Activity,
  AlertTriangle,
  Award,
  CalendarDays,
  CheckCircle2,
  Columns2,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Gauge,
  MessageSquare,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
} from "lucide-react";

import { ActionGroup } from "@/components/action-group";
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
import { ScoreBadge } from "@/components/score-badge";
import { ScoreRing } from "@/components/score-ring";
import { ScoreTrendChart } from "@/components/score-trend-chart";
import { SectionCard } from "@/components/section-card";
import { SettingsSection } from "@/components/settings-section";
import { ScoreStatCard, StatCard } from "@/components/stat-card";
import { StyleGuideErrorSample } from "@/components/style-guide-error-sample";
import { StyleGuideFlowSamples } from "@/components/style-guide-flow-samples";
import { StyleGuideFormSamples } from "@/components/style-guide-form-samples";
import { StyleGuideInteractions } from "@/components/style-guide-interactions";
import { StyleGuidePagerSample } from "@/components/style-guide-pager-sample";
import { StyleGuideTable } from "@/components/style-guide-table";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "@/components/ui/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABELS,
} from "@/lib/schemas/attendance";
import {
  INCIDENT_SEVERITIES,
  INCIDENT_SEVERITY_LABELS,
} from "@/lib/schemas/incident";
import { STUDENT_STATUSES, STUDENT_STATUS_LABELS } from "@/lib/schemas/student";
import { cn, incidentSeverityTintClass, ScoreThresholds } from "@/lib/utils";

export const metadata = {
  title: "Style guide",
};

const SECTIONS = [
  { id: "foundations", label: "Foundations" },
  { id: "components", label: "Components" },
  { id: "patterns", label: "Patterns" },
  { id: "accessibility", label: "Accessibility & RTL" },
  { id: "content", label: "Content & status" },
];

const COLOR_TOKENS = [
  { name: "background", className: "bg-background border-border" },
  { name: "foreground", className: "bg-foreground border-foreground" },
  { name: "card", className: "bg-card border-border" },
  { name: "muted", className: "bg-muted border-border" },
  { name: "primary", className: "bg-primary border-primary" },
  { name: "secondary", className: "bg-secondary border-border" },
  { name: "destructive", className: "bg-destructive border-destructive" },
  { name: "success", className: "bg-success border-success" },
  { name: "warning", className: "bg-warning border-warning" },
  { name: "info", className: "bg-info border-info" },
  { name: "RAG green", className: "bg-[var(--rag-green)] border-transparent" },
  { name: "RAG amber", className: "bg-[var(--rag-amber)] border-transparent" },
  { name: "RAG blue", className: "bg-[var(--rag-blue)] border-transparent" },
  { name: "RAG red", className: "bg-[var(--rag-red)] border-transparent" },
  {
    name: "RAG unscored",
    className: "bg-[var(--rag-unscored)] border-transparent",
  },
];

const TEXT_TOKENS = [
  { name: "primary-text", className: "text-primary-text" },
  { name: "success-text", className: "text-success-text" },
  { name: "warning-text", className: "text-warning-text" },
  { name: "info-text", className: "text-info-text" },
  { name: "destructive-text", className: "text-destructive-text" },
  { name: "rag-green-text", className: "text-[var(--rag-green-text)]" },
  { name: "rag-amber-text", className: "text-[var(--rag-amber-text)]" },
  { name: "rag-blue-text", className: "text-[var(--rag-blue-text)]" },
  { name: "rag-red-text", className: "text-[var(--rag-red-text)]" },
];

const RADII = [
  { name: "sm", className: "rounded-sm" },
  { name: "md", className: "rounded-md" },
  { name: "lg", className: "rounded-lg" },
  { name: "xl", className: "rounded-xl" },
  { name: "header", className: "rounded-header" },
];

const WIDTH_MODES = [
  { name: "Constrained", value: "72rem — default for forms and reading" },
  { name: "Wide", value: "96rem — dense lists and detail workspaces" },
  { name: "Full", value: "Fluid — dashboard and analytics" },
];

type SemanticTone =
  | "info"
  | "success"
  | "warning"
  | "destructive"
  | "accent"
  | "muted"
  | "neutral";

const SEMANTIC_TONE_CLASSES: Record<SemanticTone, string> = {
  info: "bg-[var(--info)]/10 text-info-text",
  success: "bg-success/10 text-success-text",
  warning: "bg-warning/10 text-warning-text",
  destructive: "bg-destructive/10 text-destructive-text",
  accent: "bg-primary/10 text-primary-text",
  muted: "bg-muted text-muted-foreground",
  neutral: "bg-secondary text-secondary-foreground",
};

const STUDENT_STATUS_TONES: Record<
  (typeof STUDENT_STATUSES)[number],
  SemanticTone
> = {
  TRIAL: "info",
  ACTIVE: "success",
  INACTIVE: "muted",
  ALUMNI: "neutral",
};

const ATTENDANCE_TONES: Record<
  (typeof ATTENDANCE_STATUSES)[number],
  SemanticTone
> = {
  PRESENT: "success",
  LATE: "warning",
  EXCUSED: "muted",
  ABSENT: "destructive",
};

const TRIAL_STAGES: { stage: string; label: string; tone: SemanticTone }[] = [
  { stage: "NEW", label: "New", tone: "info" },
  { stage: "CONTACTED", label: "Contacted", tone: "info" },
  { stage: "FIRST_CLASS", label: "First class", tone: "accent" },
  { stage: "CONVERTED", label: "Converted", tone: "success" },
  { stage: "LOST", label: "Lost", tone: "muted" },
];

const STATUS_VOCABULARY = [
  {
    domain: "Student (StudentStatus)",
    values: "TRIAL · ACTIVE · INACTIVE · ALUMNI",
    tones: "Info · success · muted · neutral",
  },
  {
    domain: "Trial pipeline (TrialStage)",
    values: "NEW · CONTACTED · FIRST_CLASS · CONVERTED · LOST",
    tones: "Info · accent · success · muted",
  },
  {
    domain: "Attendance (AttendanceStatus)",
    values: "PRESENT · LATE · EXCUSED · ABSENT",
    tones: "Success · warning · muted · destructive",
  },
  {
    domain: "Enrollment (EnrollmentStatus)",
    values: "ACTIVE · PAUSED · ENDED",
    tones: "Success · warning · muted",
  },
  {
    domain: "Invoice (InvoiceStatus)",
    values: "OPEN · PAID · VOID",
    tones: "Info (warning when overdue) · success · muted",
  },
  {
    domain: "Incident severity (IncidentSeverity)",
    values: "MINOR · MODERATE · SERIOUS",
    tones: "RAG green (low) · RAG amber · RAG red (high)",
  },
  {
    domain: "Incident status (IncidentStatus)",
    values: "OPEN · CLOSED",
    tones: "Warning · muted",
  },
  {
    domain: "Campaign status (CampaignStatus)",
    values: "QUEUED · SENDING · SENT · DRAFT",
    tones: "Info · warning · success · muted",
  },
] as const;

const RAG_RULES = [
  [
    "Score / compliance",
    "Higher is better",
    "High green ≥ 85% · medium amber ≥ 60% · low red",
  ],
  [
    "Incident severity",
    "Higher is worse",
    "Minor green · moderate amber · serious red",
  ],
  [
    "Belt rank",
    "Not a score",
    "Neutral chip with the belt's own colour dot and text label",
  ],
  ["Unscored / unknown", "None", "Grey"],
] as const;

const TREND_POINTS = [
  { id: "t1", score: 0.62, scoreLabel: "62%", dateLabel: "Sep" },
  { id: "t2", score: 0.7, scoreLabel: "70%", dateLabel: "Oct" },
  { id: "t3", score: 0.66, scoreLabel: "66%", dateLabel: "Nov" },
  { id: "t4", score: 0.78, scoreLabel: "78%", dateLabel: "Dec" },
  { id: "t5", score: 0.82, scoreLabel: "82%", dateLabel: "Jan" },
];

function semanticPill(className: string, label: string) {
  return (
    <Badge variant="secondary" className={cn("text-xs", className)}>
      {label}
    </Badge>
  );
}

export default function StyleGuidePage() {
  return (
    <main
      id="main-content"
      className="mx-auto flex w-full max-w-6xl flex-col gap-10 p-4 sm:p-8"
    >
      <PageHeader
        icon={Palette}
        title="Style guide"
        description="Living visual reference for the shared design system, built from the real components."
        actions={<ThemeToggle />}
      />

      <nav
        aria-label="Style guide sections"
        className="border-border/60 bg-card flex flex-wrap gap-1 rounded-xl border p-2 text-sm shadow-sm"
      >
        {SECTIONS.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="hover:bg-muted focus-visible:ring-ring rounded-md px-3 py-1.5 font-medium outline-none focus-visible:ring-2"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <section id="foundations" className="flex scroll-mt-6 flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">Foundations</h2>
          <p className="text-muted-foreground text-sm">
            Tokens, type, spacing, and radii that every composite inherits.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title="Colour tokens"
            description="Use tokens, never raw hex values. Each colour has one job: RAG for data, semantic for workflow and feedback, neutral for metadata."
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {COLOR_TOKENS.map((token) => (
                <div key={token.name} className="flex flex-col gap-1.5">
                  <div
                    className={cn(
                      "h-8 rounded-md border shadow-xs",
                      token.className,
                    )}
                  />
                  <span className="text-muted-foreground font-subtext text-xs">
                    {token.name}
                  </span>
                </div>
              ))}
              <div className="col-span-2 rounded-md border p-3 sm:col-span-3">
                <p className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                  Contrast text tokens
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">
                  {TEXT_TOKENS.map((token) => (
                    <span key={token.name} className={token.className}>
                      {token.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Typography"
            description="Poppins drives the UI. Geist is used for subtext, metadata, labels, and numbers. Keep the existing size scale."
          >
            <div className="flex flex-col gap-3">
              <p className="text-2xl leading-tight font-semibold tracking-tight">
                Page title
              </p>
              <p className="text-sm">
                Body copy uses Poppins with a comfortable line height.
              </p>
              <p className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                Geist subtext label
              </p>
              <p className="font-subtext text-2xl leading-tight font-bold tabular-nums">
                1,248
              </p>
              <p className="font-mono text-sm">STU-2026-0042</p>
              <p className="text-muted-foreground text-sm">
                Attendance 82% · Next class 18:00
              </p>
            </div>
          </SectionCard>

          <SectionCard
            title="Radius"
            description="Radius derives from the Appearance setting (10px default, 16px optional). The page header has a fixed 18px radius."
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {RADII.map((radius) => (
                <div key={radius.name} className="flex flex-col gap-1.5">
                  <div
                    className={cn(
                      "bg-muted border-border/60 h-12 border",
                      radius.className,
                    )}
                  />
                  <span className="text-muted-foreground font-subtext text-xs">
                    {radius.name}
                  </span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Spacing and page width"
            description="Cards use 24px body padding. Pages use the shared 72rem, 96rem, or full-width frame; do not add per-page width wrappers."
          >
            <div className="grid gap-3 text-sm">
              <div className="border-border/60 rounded-lg border p-3">
                <div className="bg-muted border-border/60 grid h-10 place-items-center rounded-md border border-dashed text-xs">
                  16px inner spacing
                </div>
              </div>
              <div className="border-border/60 rounded-xl border p-6">
                <div className="bg-muted border-border/60 grid h-10 place-items-center rounded-md border border-dashed text-xs">
                  24px card padding
                </div>
              </div>
              <div className="grid gap-2">
                {WIDTH_MODES.map((mode) => (
                  <div
                    key={mode.name}
                    className="border-border/60 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                  >
                    <span className="font-medium">{mode.name}</span>
                    <span className="text-muted-foreground">{mode.value}</span>
                  </div>
                ))}
              </div>
              <p className="text-muted-foreground text-xs">
                Section gaps are 16px inside groups and 24px between page
                regions.
              </p>
            </div>
          </SectionCard>
        </div>
      </section>

      <section id="components" className="flex scroll-mt-6 flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">Components</h2>
          <p className="text-muted-foreground text-sm">
            Primitive variants and the shared composites that compose them.
          </p>
        </div>

        <SectionCard
          title="Buttons"
          description="Variants extend one primitive through tokens. Action buttons carry a leading icon and keep a visible text label; icon-only buttons are reserved for compact rows and require an aria-label."
        >
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Default</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="link">Link</Button>
              <Button size="sm">Small</Button>
              <Button size="lg">Large</Button>
              <Button disabled>Disabled</Button>
              <Button variant="outline" size="icon" aria-label="More actions">
                <MoreHorizontal aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                List and detail actions
              </p>
              <ActionGroup>
                <Button variant="outline">
                  <Columns2 aria-hidden="true" className="size-4" />
                  Compare
                </Button>
                <Button variant="outline">
                  <Download aria-hidden="true" className="size-4" />
                  Export
                </Button>
                <Button variant="outline">
                  <Upload aria-hidden="true" className="size-4" />
                  Import
                </Button>
                <Button variant="outline">
                  <Send aria-hidden="true" className="size-4" />
                  Send invites
                </Button>
                <Button>
                  <Plus aria-hidden="true" className="size-4" />
                  New student
                </Button>
              </ActionGroup>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                Filters and save actions
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline">
                  <SlidersHorizontal aria-hidden="true" className="size-4" />
                  Filter
                </Button>
                <Button>
                  <Plus aria-hidden="true" className="size-4" />
                  New class
                </Button>
                <Button>
                  <Save aria-hidden="true" className="size-4" />
                  Save changes
                </Button>
                <Button variant="destructive">
                  <Trash2 aria-hidden="true" className="size-4" />
                  Delete
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                Edit and secondary actions
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline">
                  <Pencil aria-hidden="true" className="size-4" />
                  Edit
                </Button>
                <Button variant="outline">
                  <RotateCcw aria-hidden="true" className="size-4" />
                  Reopen
                </Button>
                <Button variant="outline">
                  <FileDown aria-hidden="true" className="size-4" />
                  Download PDF
                </Button>
                <Button variant="outline">
                  <ExternalLink aria-hidden="true" className="size-4" />
                  External link
                </Button>
              </div>
            </div>
            <InfoCallout title="Icon vocabulary">
              Actions use a leading Lucide icon at <code>size-4</code> with{" "}
              <code>aria-hidden=&quot;true&quot;</code>. Common dojo actions:
              Plus for create, Pencil for edit, Save for submit,
              SlidersHorizontal for filters, Download/Upload for import/export,
              Trash2 for confirmed delete, and RotateCcw for reopen or reset.
            </InfoCallout>
          </div>
        </SectionCard>

        <SectionCard
          title="Badges and status"
          description="Status is semantic and must not rely on colour alone. Workflow badges use semantic tokens; incident severity uses the fixed RAG palette; metadata stays neutral."
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>Default</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outline</Badge>
              <Badge variant="destructive">Destructive</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                Students
              </span>
              {STUDENT_STATUSES.map((status) =>
                semanticPill(
                  SEMANTIC_TONE_CLASSES[STUDENT_STATUS_TONES[status]],
                  STUDENT_STATUS_LABELS[status],
                ),
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                Attendance
              </span>
              {ATTENDANCE_STATUSES.map((status) =>
                semanticPill(
                  SEMANTIC_TONE_CLASSES[ATTENDANCE_TONES[status]],
                  ATTENDANCE_STATUS_LABELS[status],
                ),
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                Trial pipeline
              </span>
              {TRIAL_STAGES.map((stage) =>
                semanticPill(SEMANTIC_TONE_CLASSES[stage.tone], stage.label),
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                Campaigns
              </span>
              {semanticPill(SEMANTIC_TONE_CLASSES.info, "Queued")}
              {semanticPill(SEMANTIC_TONE_CLASSES.warning, "Sending")}
              {semanticPill(SEMANTIC_TONE_CLASSES.success, "Sent")}
              {semanticPill(SEMANTIC_TONE_CLASSES.muted, "Draft")}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-subtext text-muted-foreground tracking-label text-xs font-bold uppercase">
                Incident severity (RAG)
              </span>
              {INCIDENT_SEVERITIES.map((severity) => (
                <Badge
                  key={severity}
                  variant="secondary"
                  className={cn("text-xs", incidentSeverityTintClass(severity))}
                >
                  {INCIDENT_SEVERITY_LABELS[severity]}
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">System</Badge>
              <Badge variant="outline">Karate</Badge>
              <span className="bg-primary/10 text-primary-text grid size-8 place-items-center rounded-full text-xs font-semibold">
                AD
              </span>
              <span className="bg-success/10 text-success-text grid size-8 place-items-center rounded-full text-xs font-semibold">
                RE
              </span>
              <span className="bg-warning/10 text-warning-text grid size-8 place-items-center rounded-full text-xs font-semibold">
                VI
              </span>
              <span className="bg-card border-border/60 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium">
                <span
                  className="bg-foreground size-2 rounded-full"
                  aria-hidden="true"
                />
                Black belt
              </span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Progress and scores"
          description="Always pair the bar, badge, or ring with a readable value. Workflow progress uses semantic tokens; score and compliance bars use the fixed RAG palette."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  Workflow progress
                </p>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={64} label="Progress" tone="accent" />
                  </div>
                  <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                    64%
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={25} label="Progress" tone="info" />
                  </div>
                  <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                    25%
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={100} label="Progress" tone="success" />
                  </div>
                  <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                    100%
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  Score and compliance bars
                </p>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={93} label="Score" tone="rag-green" />
                  </div>
                  <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                    93%
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={74} label="Score" tone="rag-amber" />
                  </div>
                  <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                    74%
                  </span>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar value={42} label="Score" tone="rag-red" />
                  </div>
                  <span className="text-muted-foreground w-9 text-end text-xs tabular-nums">
                    42%
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground font-subtext tracking-label text-xs font-bold uppercase">
                  Stacked attendance breakdown
                </p>
                <StackedProgressBar
                  label="Attendance split: 68% present, 16% late, 10% excused, 6% absent"
                  segments={[
                    { value: 68, tone: "rag-green", label: "Present 68%" },
                    { value: 16, tone: "rag-amber", label: "Late 16%" },
                    { value: 10, tone: "rag-blue", label: "Excused 10%" },
                    { value: 6, tone: "rag-red", label: "Absent 6%" },
                  ]}
                />
                <p className="text-muted-foreground text-xs">
                  Present 68% · Late 16% · Excused 10% · Absent 6%
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <ScoreBadge score={0.93} />
                <ScoreBadge score={0.74} />
                <ScoreBadge score={0.42} />
                <ScoreBadge score={null} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <ScoreRing score={0.93} ariaLabel="Overall score: 93%" />
                <ScoreRing score={0.74} ariaLabel="Overall score: 74%" />
                <ScoreRing score={0.42} ariaLabel="Overall score: 42%" />
                <ScoreRing score={null} ariaLabel="Not scored" />
              </div>
              <div className="bg-muted/30 border-border/60 rounded-lg border px-4 py-3">
                <ScoreTrendChart
                  points={TREND_POINTS}
                  ariaLabel="Attendance score history improving from 62% to 82%"
                />
              </div>
              <p className="text-muted-foreground text-xs">
                Score thresholds default to green ≥ 85% and amber ≥ 60% (
                <code>ScoreThresholds</code> in <code>lib/utils.ts</code>).
                Charts keep an accessible label and show the latest value in
                text.
              </p>
            </div>
          </div>
        </SectionCard>

        <StyleGuideFormSamples />

        <StyleGuideFlowSamples />

        <SectionCard
          title="Links and markdown"
          description="Inline links use the shared Link primitive with a visible focus ring. Markdown blocks use MarkdownContent so headings, lists, tables, and code share one token-based style."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-muted-foreground">
                Primary link:{" "}
                <Link href="#foundations">Jump to foundations</Link>
              </p>
              <p className="text-muted-foreground">
                Muted link:{" "}
                <Link href="#components" variant="muted">
                  Browse components
                </Link>
              </p>
            </div>
            <MarkdownContent
              className="border-border/60 rounded-lg border p-4"
              markdown={
                "**Markdown** blocks share one stylesheet.\n\n- Lists use token spacing\n- [Links](#foundations) stay readable\n\n`inline code` uses the mono font."
              }
            />
          </div>
        </SectionCard>

        <StyleGuideTable />

        <SectionCard
          title="Overlays and feedback"
          description="Sheets keep the page in context. Destructive actions always ask for confirmation. Row actions use the ellipsis menu. Toasts use the shared larger card with a semantic icon tint below the modal layer."
        >
          <StyleGuideInteractions />
        </SectionCard>

        <div className="grid gap-3 lg:grid-cols-3">
          <InfoCallout title="Definition pattern">
            Use InfoCallout for definitions, explanations, and warning notes
            instead of ad hoc tinted paragraphs.
          </InfoCallout>
          <InfoCallout tone="warning" title="Attention note">
            Use the warning tone for conditions that need follow-up.
          </InfoCallout>
          <InfoCallout tone="neutral" title="Neutral note">
            Use the neutral tone for supplementary context and definitions.
          </InfoCallout>
        </div>

        <EmptyState
          icon="students"
          title="No students yet"
          description="Add your first student to start tracking attendance, belts and memberships."
          compact
          action={
            <Button size="sm">
              <Plus aria-hidden="true" className="size-4" />
              New student
            </Button>
          }
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <EmptyState
            compact
            icon="classes"
            title="No classes yet"
            description="Create a class to build your weekly schedule."
          />
          <EmptyState
            compact
            icon="attendance"
            title="No attendance yet"
            description="Mark a session to see rates here."
          />
          <EmptyState
            compact
            icon="invoices"
            title="No invoices yet"
            description="Billing documents appear here."
          />
          <EmptyState
            compact
            icon="compliance"
            title="No agreements pending"
            description="Outstanding signatures appear here."
          />
        </div>
      </section>

      <section id="patterns" className="flex scroll-mt-6 flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">Patterns</h2>
          <p className="text-muted-foreground text-sm">
            Reusable page recipes. Prefer these composites over rebuilding the
            markup on each page.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Active students"
            value={128}
            icon={<Users aria-hidden="true" className="size-4" />}
            tone="neutral"
            note="Across 3 locations"
          />
          <StatCard
            label="Classes today"
            value={9}
            icon={<CalendarDays aria-hidden="true" className="size-4" />}
            tone="accent"
            note="4 disciplines"
          />
          <StatCard
            label="Open trials"
            value={6}
            icon={<Activity aria-hidden="true" className="size-4" />}
            tone="warning"
            note="2 need follow-up"
          />
          <StatCard
            label="Overdue invoices"
            value={3}
            icon={<FileText aria-hidden="true" className="size-4" />}
            tone="danger"
            note="Oldest 18 days"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Open incidents"
            value={2}
            icon={<AlertTriangle aria-hidden="true" className="size-4" />}
            tone="warning"
            note="1 requires follow-up"
          />
          <StatCard
            label="Application health"
            value="Operational"
            icon={<CheckCircle2 aria-hidden="true" className="size-4" />}
            tone="success"
            note="All scheduled jobs healthy"
          />
          <ScoreStatCard
            label="Average attendance"
            score={0.82}
            icon={<Gauge aria-hidden="true" className="size-4" />}
            tone="accent"
            note="Last 90 days"
            thresholds={ScoreThresholds}
          />
        </div>

        <SectionCard
          title="Section card"
          description="Presentation-only shell for grouped content."
          actions={
            <Button type="button" variant="outline" size="sm">
              <Pencil aria-hidden="true" className="size-4" />
              Edit
            </Button>
          }
        >
          <p className="text-muted-foreground text-sm">
            The body keeps the current 24px padding unless the section is flush.
            Use this for content groups that are not settings sections.
          </p>
        </SectionCard>

        <SettingsSection
          icon={MessageSquare}
          title="Settings section"
          description="Admin sections share one tinted head band."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FilterField label="School name" htmlFor="sg-settings-name">
              <Input id="sg-settings-name" defaultValue="Mitch Dojo" />
            </FilterField>
            <FilterField
              label="Belt discipline"
              htmlFor="sg-settings-discipline"
            >
              <Select defaultValue="karate">
                <SelectTrigger id="sg-settings-discipline" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="karate">Karate</SelectItem>
                  <SelectItem value="bjj">Brazilian Jiu-Jitsu</SelectItem>
                  <SelectItem value="judo">Judo</SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
          </div>
        </SettingsSection>

        <FilterBar
          trailing={
            <>
              <Button type="button" variant="outline" size="sm">
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                Filter
              </Button>
              <div
                role="group"
                aria-label="Scope sample"
                className="border-border/60 inline-flex items-center rounded-lg border p-0.5"
              >
                <span
                  aria-current="page"
                  className="bg-muted text-foreground rounded-md px-3 py-1.5 text-sm font-medium"
                >
                  All
                </span>
                <span className="text-muted-foreground px-3 py-1.5 text-sm font-medium">
                  Active
                </span>
                <span className="text-muted-foreground px-3 py-1.5 text-sm font-medium">
                  Trial
                </span>
              </div>
            </>
          }
        >
          <FilterField label="Search" htmlFor="sg-filter-search">
            <Input
              id="sg-filter-search"
              placeholder="Name, email or phone…"
              className="w-48"
            />
          </FilterField>
          <FilterField label="Status" htmlFor="sg-filter-status">
            <Select defaultValue="all">
              <SelectTrigger id="sg-filter-status" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="TRIAL">Trial</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
                <SelectItem value="ALUMNI">Alumni</SelectItem>
              </SelectContent>
            </Select>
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

        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title="Loading skeleton"
            description="Route loading files compose the PageSkeleton presets."
          >
            <div className="border-border/60 rounded-lg border p-4">
              <PageSkeleton>
                <PageSkeleton.Header />
                <PageSkeleton.Filters />
                <PageSkeleton.Table height="h-32" />
              </PageSkeleton>
            </div>
          </SectionCard>
          <SectionCard
            title="Error state"
            description="Error boundaries share RouteError for a consistent retry affordance."
          >
            <div className="border-border/60 rounded-lg border p-4">
              <StyleGuideErrorSample />
            </div>
          </SectionCard>
        </div>

        <SectionCard
          title="Pagination"
          description="Use ListPager for URL-driven paging and Pagination for client lists."
        >
          <StyleGuidePagerSample />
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
          title="Table frame"
          description="Bordered scrollable table inside a card shell; DataTableShell wraps the title, actions and footer."
        >
          <DataTableShell
            title="Upcoming sessions"
            description="Roster preview."
            actions={
              <Button size="sm" variant="outline">
                <CalendarDays aria-hidden="true" className="size-4" />
                Schedule
              </Button>
            }
          >
            <TableFrame embedded>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Session</TableHead>
                    <TableHead>Coach</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>Tuesday Karate — 18:00</TableCell>
                    <TableCell>Sensei Morgan</TableCell>
                    <TableCell>
                      <Badge variant="secondary">Scheduled</Badge>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>Thursday BJJ — 19:30</TableCell>
                    <TableCell>Coach Rivera</TableCell>
                    <TableCell>
                      <Badge variant="outline">Cancelled</Badge>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableFrame>
          </DataTableShell>
        </SectionCard>
      </section>

      <section id="accessibility" className="flex scroll-mt-6 flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">Accessibility &amp; RTL</h2>
          <p className="text-muted-foreground text-sm">
            These are release criteria, not optional polish.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title="Focus, labels, and contrast"
            description="Focus uses the ring token. Icon-only buttons need an accessible name. Test the saved primary against its foreground; the default palette passes, but some custom accents do not."
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button>Focusable button</Button>
                <Button variant="outline" size="icon" aria-label="Open actions">
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                </Button>
              </div>
              <FilterField label="Email" htmlFor="sg-focus-email">
                <Input id="sg-focus-email" type="email" className="max-w-sm" />
              </FilterField>
              <p className="text-muted-foreground text-sm">
                Tinted badges use the semantic colour on a low-opacity tint.
                Check contrast when the primary accent is customised; the
                default palette is tuned for this treatment. Do not rely on a
                coloured border or background alone to communicate status.
              </p>
            </div>
          </SectionCard>

          <SectionCard
            title="RTL and logical spacing"
            description="Arabic sets the document direction to RTL. Use logical properties so layouts mirror without special cases."
          >
            <div dir="rtl" className="border-border/60 rounded-xl border p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  نموذج من اليمين إلى اليسار
                </span>
                <Badge variant="secondary">RTL</Badge>
              </div>
              <p className="text-muted-foreground mt-2 text-sm">
                Use <code>text-end</code>, <code>ms-*</code>, <code>me-*</code>,{" "}
                <code>ps-*</code>, and <code>pe-*</code>.
              </p>
              <div className="mt-3 flex max-w-sm flex-col gap-2">
                <ProgressBar
                  value={65}
                  tone="accent"
                  label="RTL progress 65%"
                />
                <div className="flex items-center gap-2 text-sm">
                  <Award className="size-4" aria-hidden="true" />
                  <span>Belt progress 65%</span>
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </section>

      <section id="content" className="flex scroll-mt-6 flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">Content &amp; status</h2>
          <p className="text-muted-foreground text-sm">
            Keep wording and status semantics consistent across every surface.
          </p>
        </div>

        <SectionCard
          title="Status vocabulary"
          description="Map the Prisma enums to one consistent semantic tone. Every badge includes its text label."
        >
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Domain</TableHead>
                  <TableHead>Stored values</TableHead>
                  <TableHead>Tone</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {STATUS_VOCABULARY.map((row) => (
                  <TableRow key={row.domain}>
                    <TableCell className="font-medium">{row.domain}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {row.values}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {row.tones}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
        </SectionCard>

        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard
            title="RAG palette"
            description="RAG is data-only: scores, compliance bands and incident severity. Never use it for workflow status, workflow progress, chrome, or metadata."
          >
            <div className="flex flex-col gap-3 text-sm">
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
              <p className="text-muted-foreground">
                Blue is a secondary RAG data accent (for example excused
                attendance or a medium band), not a workflow colour. Only
                Primary and Secondary are configurable in Appearance; RAG is a
                semantic system, not branding.
              </p>
            </div>
          </SectionCard>

          <SectionCard
            title="Do and avoid"
            description="These are the rules that most often prevent visual drift."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-success-text mb-2 text-sm font-semibold">
                  Do
                </p>
                <ul className="text-muted-foreground list-disc space-y-1 ps-4 text-sm">
                  <li>Use tokens and shared composites.</li>
                  <li>
                    Keep RAG for data, semantic for workflow, neutral for
                    metadata.
                  </li>
                  <li>Give action buttons a leading icon and visible label.</li>
                  <li>Keep 24px card padding and the current type scale.</li>
                  <li>Hide gated controls instead of disabling them.</li>
                  <li>Keep sorting, filters, and empty states intact.</li>
                  <li>Use logical properties for RTL.</li>
                </ul>
              </div>
              <div>
                <p className="text-destructive-text mb-2 text-sm font-semibold">
                  Avoid
                </p>
                <ul className="text-muted-foreground list-disc space-y-1 ps-4 text-sm">
                  <li>Raw hex, arbitrary spacing, or new radii.</li>
                  <li>
                    Recreating page headers, cards, tables, or form controls.
                  </li>
                  <li>
                    Using RAG for buttons, chrome, workflow status, or workflow
                    progress.
                  </li>
                  <li>
                    Using semantic status colours for scores or incident
                    severity.
                  </li>
                  <li>Colour-only status or progress.</li>
                  <li>Hardcoded strings or English-only dates.</li>
                  <li>
                    Using base semantic text classes on tints instead of the
                    <code>*-text</code> contrast tokens.
                  </li>
                </ul>
              </div>
            </div>
          </SectionCard>
        </div>
      </section>

      <footer className="border-border/60 text-muted-foreground border-t pt-4 text-xs">
        Developer reference: <code>DOJO_UI_POLISH_PLAYBOOK.md</code> ·
        operational rules: <code>AGENTS.md</code> · implementation:{" "}
        <code>app/style-guide/page.tsx</code>
      </footer>
    </main>
  );
}
