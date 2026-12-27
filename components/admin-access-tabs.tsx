import { Link } from "@/components/ui/link";
import type { AdminAccessTab } from "@/lib/admin-access";
import { cn } from "@/lib/utils";

export function AdminAccessTabs({
  label,
  items,
}: {
  label: string;
  items: AdminAccessTab[];
}) {
  if (items.length <= 1) return null;
  return (
    <nav
      aria-label={label}
      className="border-border/60 bg-card flex w-fit max-w-full flex-wrap gap-1 rounded-xl border p-1 shadow-sm"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          variant="unstyled"
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
            item.active
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          )}
        >
          {item.label}
          {typeof item.count === "number" ? (
            <span className="text-muted-foreground text-xs font-normal tabular-nums">
              {item.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
