import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function TableFrame({
  children,
  busy = false,
  embedded = false,
  className,
}: {
  children: ReactNode;
  busy?: boolean;
  embedded?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-busy={busy || undefined}
      className={cn(
        "overflow-x-auto",
        !embedded && "border-border/60 rounded-xl border",
        busy && "pointer-events-none opacity-60",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DataTableShell({
  title,
  description,
  actions,
  footer,
  children,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-card border-border/60 overflow-hidden rounded-xl border shadow-sm">
      {title || description || actions ? (
        <div className="border-border/60 flex flex-wrap items-center justify-between gap-2 border-b px-6 py-4">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-base font-semibold">{title}</h2>
            ) : null}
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
      ) : null}
      {children}
      {footer ? (
        <div className="border-border/60 border-t px-6 py-4">{footer}</div>
      ) : null}
    </section>
  );
}
