import type { ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

type InfoCalloutProps = {
  tone?: "info" | "warning" | "neutral";
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
};

const TONES = {
  info: "border-info/25 bg-info/5",
  warning: "border-warning/30 bg-warning/10",
  neutral: "border-border/60 bg-muted/30",
} as const;

export function InfoCallout({
  tone = "info",
  title,
  children,
  icon,
}: InfoCalloutProps) {
  return (
    <div className={cn("flex gap-3 rounded-xl border p-3", TONES[tone])}>
      <span
        className="text-muted-foreground mt-0.5 shrink-0"
        aria-hidden="true"
      >
        {icon ??
          (tone === "warning" ? (
            <TriangleAlert className="size-4" />
          ) : (
            <Info className="size-4" />
          ))}
      </span>
      <div className="min-w-0 text-sm">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}
