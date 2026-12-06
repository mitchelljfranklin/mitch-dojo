import Link from "next/link";
import { Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";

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
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-md border p-6 text-center">
      <Lock className="text-muted-foreground size-8" aria-hidden />
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground text-sm">
        {required
          ? translate("lockedBody", {
              belt: required.beltName,
              discipline: required.disciplineName,
            })
          : translate("lockedGeneric")}
      </p>
      <Button asChild size="sm" variant="outline">
        <Link href="/learn">{translate("back")}</Link>
      </Button>
    </div>
  );
}
