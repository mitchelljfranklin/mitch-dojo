import { getTranslations } from "next-intl/server";
import { CheckCircle2, Circle, ChevronRight } from "lucide-react";

import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/components/ui/link";
import {
  summarizeLearningSetup,
  type LearningSetupChecklistItem,
} from "@/lib/learning/setup";
import { cn } from "@/lib/utils";

export async function LearningSetupChecklist({
  items,
}: {
  items: LearningSetupChecklistItem[];
}) {
  const translate = await getTranslations("AdminLearning.setup");
  const progress = summarizeLearningSetup(items);
  if (progress.total === 0 || progress.complete) return null;

  return (
    <SectionCard
      id="setup"
      className="scroll-mt-[calc(var(--app-header-height)+1rem)]"
      title={translate("title")}
      description={translate("description")}
      actions={
        <Badge variant="secondary" className="tabular-nums">
          {translate("progress", {
            done: progress.done,
            total: progress.total,
          })}
        </Badge>
      }
    >
      <ul className="divide-border/60 divide-y">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              variant="unstyled"
              className="focus-visible:ring-ring/50 group flex items-start justify-between gap-3 rounded-md py-2.5 outline-none focus-visible:ring-2"
            >
              <span className="flex min-w-0 items-start gap-3">
                {item.done ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="text-success-text mt-0.5 size-4 shrink-0"
                  />
                ) : (
                  <Circle
                    aria-hidden="true"
                    className="text-muted-foreground mt-0.5 size-4 shrink-0"
                  />
                )}
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {translate(`items.${item.id}`)}
                    {item.optional ? (
                      <Badge variant="outline" className="text-xs">
                        {translate("optional")}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {translate(`hints.${item.id}`)}
                  </span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <Badge
                  variant="secondary"
                  className={cn(
                    item.done
                      ? "bg-success/10 text-success-text"
                      : "bg-warning/10 text-warning-text",
                  )}
                >
                  {item.done ? translate("done") : translate("todo")}
                </Badge>
                <ChevronRight
                  aria-hidden="true"
                  className="text-muted-foreground size-4 rtl:rotate-180"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
