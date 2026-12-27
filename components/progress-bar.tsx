import { cn } from "@/lib/utils";

export type ProgressTone =
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "muted"
  | "info"
  | "rag-green"
  | "rag-amber"
  | "rag-blue"
  | "rag-red"
  | "rag-unscored";

const TONE_FILL: Record<ProgressTone, string> = {
  accent: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  muted: "bg-muted-foreground",
  info: "bg-[var(--info)]",
  "rag-green": "bg-[var(--rag-green)]",
  "rag-amber": "bg-[var(--rag-amber)]",
  "rag-blue": "bg-[var(--rag-blue)]",
  "rag-red": "bg-[var(--rag-red)]",
  "rag-unscored": "bg-[var(--rag-unscored)]",
};

type ProgressBarProps = {
  value: number;
  tone?: ProgressTone;
  label?: string;
  className?: string;
  trackClassName?: string;
};

export function ProgressBar({
  value,
  tone = "accent",
  label,
  className,
  trackClassName,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-label={label}
      className={cn("bg-muted h-2 w-full rounded-full", trackClassName)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all",
          TONE_FILL[tone],
          className,
        )}
        style={{ width: `${Math.round(clamped)}%` }}
      />
    </div>
  );
}

type Segment = { value: number; tone: ProgressTone; label?: string };

export function StackedProgressBar({
  segments,
  label,
}: {
  segments: Segment[];
  label?: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <div
      role="img"
      aria-label={label}
      className="bg-muted flex h-2 w-full gap-px overflow-hidden rounded-full"
    >
      {segments.map((segment, index) => (
        <div
          key={index}
          aria-label={segment.label}
          className={cn("h-full", TONE_FILL[segment.tone])}
          style={{
            width: total > 0 ? `${(segment.value / total) * 100}%` : "0%",
          }}
        />
      ))}
    </div>
  );
}
