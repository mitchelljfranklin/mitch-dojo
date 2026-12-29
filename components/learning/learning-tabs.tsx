import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";

export async function LearningTabs({
  active,
  showLearners = true,
}: {
  active: "pages" | "learners";
  showLearners?: boolean;
}) {
  const translate = await getTranslations("AdminLearning.tabs");
  const items = [
    { key: "pages" as const, href: "/admin/learning" },
    ...(showLearners
      ? [{ key: "learners" as const, href: "/admin/learning/learners" }]
      : []),
  ];
  if (items.length <= 1) return null;
  return (
    <nav
      aria-label={translate("label")}
      className="border-border/70 flex flex-wrap gap-1 border-b pb-2"
    >
      {items.map((item) => {
        const isActive = active === item.key;
        return (
          <Button
            key={item.key}
            asChild
            size="sm"
            variant={isActive ? "secondary" : "ghost"}
          >
            <Link href={item.href} aria-current={isActive ? "page" : undefined}>
              {translate(item.key)}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
