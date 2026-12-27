import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function SettingsSection({
  icon: Icon,
  title,
  description,
  actions,
  children,
  flush = false,
  variant = "default",
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <section className="bg-card border-border/60 overflow-hidden rounded-xl border shadow-sm">
      <div
        className={cn(
          "border-border/60 flex flex-wrap items-center gap-3 border-b px-6 py-4",
          variant === "destructive" && "bg-destructive/5",
        )}
      >
        <div
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl shadow-sm",
            variant === "destructive"
              ? "bg-destructive/10 text-destructive-text"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold" dir="auto">
            {title}
          </h2>
          {description ? (
            <p className="text-muted-foreground mt-0.5 text-sm">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      <div className={cn(!flush && "p-6")}>{children}</div>
    </section>
  );
}
