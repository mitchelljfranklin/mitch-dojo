import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function FilterField({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1", className)}>
      <label
        htmlFor={htmlFor}
        className="text-muted-foreground font-subtext text-sm font-medium"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function FilterBar({
  children,
  trailing,
  embedded = false,
}: {
  children: ReactNode;
  trailing?: ReactNode;
  embedded?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end gap-3",
        !embedded && "bg-card border-border/60 rounded-xl border p-4 shadow-sm",
      )}
    >
      <div className="flex flex-1 flex-wrap items-end gap-3">{children}</div>
      {trailing ? (
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {trailing}
        </div>
      ) : null}
    </div>
  );
}
