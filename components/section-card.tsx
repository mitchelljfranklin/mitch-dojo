import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionCardProps = {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  header?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  id?: string;
  className?: string;
};

export function SectionCard({
  title,
  description,
  actions,
  header,
  children,
  flush = false,
  id,
  className,
}: SectionCardProps) {
  return (
    <section
      id={id}
      data-slot="section-card"
      className={cn(
        "bg-card border-border/60 overflow-hidden rounded-xl border shadow-sm",
        className,
      )}
    >
      {header ??
        (title || description || actions ? (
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
        ) : null)}
      <div className={cn(!flush && "p-6")}>{children}</div>
    </section>
  );
}
