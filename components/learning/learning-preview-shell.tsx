import type { ReactNode } from "react";
import { Eye } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/brand-mark";
import { LearningMobileNav } from "@/components/learning/learning-mobile-nav";
import { LearningNav } from "@/components/learning/learning-nav";
import { Badge } from "@/components/ui/badge";
import type { LearningMenuNode } from "@/lib/db/learning";

// Learner chrome rendered with the selected student's real menu for staff
// preview; it is explicitly marked as a staff-only preview and never exposes
// learner account actions. Menu entries render as non-navigating text so
// clicking them cannot leave the admin preview for the learner login.
export async function LearningPreviewShell({
  menu,
  studentName,
  children,
}: {
  menu: LearningMenuNode[];
  studentName: string;
  children: ReactNode;
}) {
  const translate = await getTranslations("AdminLearning");

  return (
    <div className="bg-background overflow-clip rounded-xl border shadow-sm">
      <header className="border-b">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark />
            <Badge className="bg-warning/10 text-warning-text">
              <Eye className="size-3" aria-hidden="true" />
              {translate("previewShellLabel")}
            </Badge>
            <span className="text-muted-foreground text-sm" dir="auto">
              {studentName}
            </span>
          </div>
          <div className="md:hidden">
            <LearningMobileNav>
              <LearningNav nodes={menu} preview />
            </LearningMobileNav>
          </div>
        </div>
      </header>
      <div className="grid gap-6 p-4 md:grid-cols-[220px_minmax(0,1fr)] md:items-start">
        <aside className="hidden md:sticky md:top-[calc(var(--app-header-height)+1rem)] md:block md:max-h-[calc(100vh-var(--app-header-height)-2rem)] md:self-start md:overflow-y-auto md:border-e md:pe-4">
          <LearningNav nodes={menu} preview />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
