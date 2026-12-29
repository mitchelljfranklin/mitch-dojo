import { getFormatter, getTranslations } from "next-intl/server";

import { RestoreLearningPageRevisionButton } from "@/components/learning/restore-learning-revision-button";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import type { LearningPageRevisionSummary } from "@/lib/db/learning";

export async function LearningPageHistory({
  pageId,
  revisions,
  canEdit,
}: {
  pageId: string;
  revisions: LearningPageRevisionSummary[];
  canEdit: boolean;
}) {
  const translate = await getTranslations("AdminLearning.history");
  const formatter = await getFormatter();

  return (
    <SectionCard
      id="history"
      className="scroll-mt-[calc(var(--app-header-height)+1rem)]"
      title={translate("title")}
      description={translate("description")}
    >
      {revisions.length === 0 ? (
        <p className="text-muted-foreground text-sm">{translate("empty")}</p>
      ) : (
        <ol className="divide-border/60 divide-y rounded-lg border">
          {revisions.map((revision, index) => {
            const current = index === 0;
            const date = formatter.dateTime(revision.createdAt, {
              dateStyle: "medium",
              timeStyle: "short",
            });
            return (
              <li
                key={revision.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={current ? "secondary" : "outline"}>
                      {translate("version", { revision: revision.revision })}
                    </Badge>
                    {current ? (
                      <Badge
                        variant="secondary"
                        className="bg-success/10 text-success-text"
                      >
                        {translate("current")}
                      </Badge>
                    ) : null}
                    <span className="truncate text-sm font-medium" dir="auto">
                      {revision.title}
                    </span>
                  </div>
                  <span className="text-muted-foreground text-xs" dir="auto">
                    {revision.createdByName
                      ? translate("createdBy", {
                          name: revision.createdByName,
                          date,
                        })
                      : translate("created", { date })}
                  </span>
                </div>
                {canEdit && !current ? (
                  <RestoreLearningPageRevisionButton
                    pageId={pageId}
                    revisionId={revision.id}
                    revision={revision.revision}
                    createdAt={date}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </SectionCard>
  );
}
