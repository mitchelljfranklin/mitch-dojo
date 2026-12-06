import { MarkdownContent } from "@/components/learning/markdown-content";
import { LearningVideo } from "@/components/learning/learning-video";
import type { LearningPageRow } from "@/lib/db/learning";

export function LearningPageView({ page }: { page: LearningPageRow }) {
  return (
    <article className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{page.title}</h1>
        {page.summary ? (
          <p className="text-muted-foreground text-sm">{page.summary}</p>
        ) : null}
      </header>
      {page.videoId ? (
        <LearningVideo videoId={page.videoId} title={page.title} />
      ) : null}
      <MarkdownContent markdown={page.bodyMarkdown} />
    </article>
  );
}
