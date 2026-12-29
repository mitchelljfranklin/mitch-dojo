import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/section-card";
import type { LearningHealthIssue } from "@/lib/learning/health";

// Structural warnings for the page tree: things that would confuse learners or
// staff but do not block publishing.
export async function LearningHealthPanel({
  issues,
  canAuthor = true,
  canEditStudents = false,
}: {
  issues: LearningHealthIssue[];
  canAuthor?: boolean;
  canEditStudents?: boolean;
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
              className="flex flex-wrap items-start justify-between gap-2 rounded-md border p-2"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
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
                </div>
                <p className="text-muted-foreground text-xs">
                  {translate(`guidance.${issue.code}`)}
                </p>
                {issue.offendingPages && issue.offendingPages.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">
                      {translate("offendingPages")}
                    </span>
                    {issue.offendingPages.map((offending) => (
                      <Link
                        key={offending.id}
                        href={`/admin/learning/${offending.id}`}
                        className="text-primary-text font-medium underline-offset-4 hover:underline"
                      >
                        {offending.title}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
              {canAuthor &&
              issue.fixHref &&
              (issue.code !== "scheduleNoLinkedStudents" || canEditStudents) ? (
                <Link
                  href={issue.fixHref}
                  className="text-primary-text inline-flex items-center gap-1 text-xs font-medium underline-offset-4 hover:underline"
                >
                  {translate(`fixes.${issue.code}`)}
                  <ArrowRight
                    className="size-3.5 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
