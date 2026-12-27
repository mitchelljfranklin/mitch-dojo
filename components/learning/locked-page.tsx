import Link from "next/link";
import { ArrowLeft, ChevronRight, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SectionCard } from "@/components/section-card";
import { Button } from "@/components/ui/button";
import type { LearningPageLink } from "@/lib/db/learning";
import type { RequiredRank } from "@/lib/learning/access";

export async function LockedPage({
  title,
  required,
  currentRankLabel,
  unlockedPages,
  preview = false,
}: {
  title: string;
  required: RequiredRank | null;
  currentRankLabel?: string | null;
  unlockedPages?: LearningPageLink[];
  preview?: boolean;
}) {
  const translate = await getTranslations("LearningUI.page");
  const Heading = preview ? "h2" : "h1";
  return (
    <SectionCard className="mx-auto w-full max-w-md">
      <div className="flex flex-col items-center gap-3 text-center">
        <Lock className="text-muted-foreground size-8" aria-hidden="true" />
        <Heading className="text-xl font-semibold tracking-tight" dir="auto">
          {title}
        </Heading>
        <p className="text-muted-foreground text-sm">
          {required
            ? translate("lockedBody", {
                belt: required.beltName,
                discipline: required.disciplineName,
              })
            : translate("lockedGeneric")}
        </p>
        <p className="text-muted-foreground text-sm">
          {currentRankLabel
            ? translate("lockedCurrentRank", { rank: currentRankLabel })
            : translate("lockedCurrentRankNone")}
        </p>
        <p className="text-muted-foreground text-sm">
          {translate("lockedAskInstructor")}
        </p>
        {!preview && unlockedPages && unlockedPages.length > 0 ? (
          <div className="w-full border-t pt-3 text-start">
            <p className="text-muted-foreground tracking-label mb-2 text-xs font-semibold uppercase">
              {translate("lockedUnlockedTitle")}
            </p>
            <ul className="flex flex-col gap-1">
              {unlockedPages.map((page) => (
                <li key={page.id}>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="h-auto w-full justify-between py-1.5"
                  >
                    <Link href={`/learn/${page.slug}`}>
                      <span className="min-w-0 truncate" dir="auto">
                        {page.title}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 rtl:rotate-180"
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {!preview ? (
          <Button asChild size="sm" variant="outline">
            <Link href="/learn">
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
              {translate("back")}
            </Link>
          </Button>
        ) : null}
      </div>
    </SectionCard>
  );
}
