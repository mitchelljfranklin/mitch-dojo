import { BookOpen } from "lucide-react";

import { MarkdownContent } from "@/components/learning/markdown-content";
import { LearningVideo } from "@/components/learning/learning-video";
import { PageHeader } from "@/components/page-header";
import type { LearningPageRow } from "@/lib/db/learning";

export function LearningPageView({
  page,
  beforeContent,
}: {
  page: LearningPageRow;
  beforeContent?: React.ReactNode;
}) {
  return (
    <article className="flex flex-col gap-5">
      <PageHeader
        icon={BookOpen}
        title={page.title}
        description={page.summary ?? undefined}
      />
      {beforeContent}
      {page.videoId ? (
        <LearningVideo videoId={page.videoId} title={page.title} />
      ) : null}
      <MarkdownContent markdown={page.bodyMarkdown} />
    </article>
  );
}
