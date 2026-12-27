import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/section-card";
import type { LearningHealthIssue } from "@/lib/learning/health";

// Structural warnings for the page tree: things that would confuse learners or
// staff but do not block publishing.
export async function LearningHealthPanel({
  issues,
}: {
  issues: LearningHealthIssue[];
}) {
  const translate = await getTranslations("AdminLearning.health");

  return (
    <SectionCard
      title={translate("title")}
      description={translate("description")}
    >
      {issues.length === 0 ? (
        <p className="text-success-text text-sm">{translate("ok")}</p>
      ) : (
        <ul className="flex flex-col gap-2 text-sm">
          {issues.map((issue, index) => (
            <li
              key={`${issue.code}-${issue.pageId ?? "global"}-${index}`}
              className="flex flex-wrap items-center gap-2 rounded-md border p-2"
            >
              <Badge variant="outline">
                {translate(`issues.${issue.code}`)}
              </Badge>
              {issue.title ? (
                issue.pageId ? (
                  <Link
                    href={`/admin/learning/${issue.pageId}`}
                    className="font-medium hover:underline"
                  >
                    {issue.title}
                  </Link>
                ) : (
                  <span className="font-medium">{issue.title}</span>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
