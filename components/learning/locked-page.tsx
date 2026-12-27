import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SectionCard } from "@/components/section-card";
import { Button } from "@/components/ui/button";
import type { RequiredRank } from "@/lib/learning/access";

export async function LockedPage({
  title,
  required,
}: {
  title: string;
  required: RequiredRank | null;
}) {
  const translate = await getTranslations("LearningUI.page");
  return (
    <SectionCard className="mx-auto w-full max-w-md">
      <div className="flex flex-col items-center gap-3 text-center">
        <Lock className="text-muted-foreground size-8" aria-hidden="true" />
        <h1 className="text-xl font-semibold tracking-tight" dir="auto">
          {title}
        </h1>
        <p className="text-muted-foreground text-sm">
          {required
            ? translate("lockedBody", {
                belt: required.beltName,
                discipline: required.disciplineName,
              })
            : translate("lockedGeneric")}
        </p>
        <Button asChild size="sm" variant="outline">
          <Link href="/learn">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            {translate("back")}
          </Link>
        </Button>
      </div>
    </SectionCard>
  );
}
