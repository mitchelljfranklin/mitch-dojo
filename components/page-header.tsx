import type { LucideIcon } from "lucide-react";

export function PageHeader({
  icon: Icon,
  title,
  description,
  meta,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="rounded-header bg-muted/70 flex flex-wrap items-center gap-3 p-3">
      <div className="bg-card text-muted-foreground grid size-10 shrink-0 place-items-center rounded-xl shadow-sm">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="text-2xl font-semibold tracking-tight" dir="auto">
          {title}
        </h1>
        {description ? (
          <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>
        ) : null}
        {meta ? <div className="mt-1">{meta}</div> : null}
      </div>
      {actions ? (
        <div className="ms-auto flex flex-wrap items-center gap-2 print:hidden">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
