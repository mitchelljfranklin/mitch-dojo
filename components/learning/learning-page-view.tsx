import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight, BookOpen, Clock, Lock } from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { MarkdownContent } from "@/components/learning/markdown-content";
import { LearningVideo } from "@/components/learning/learning-video";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  LearnerRankSummary,
  LearningPageNeighbors,
  LearningPageRow,
} from "@/lib/db/learning";
import { formatLearnerRanks } from "@/lib/learning/ranks";
import { estimateReadMinutes } from "@/lib/learning/read-time";
import {
  extractLearningHeadings,
  learningHeadingAnchorId,
  shouldShowLearningToc,
} from "@/lib/learning/toc";

function pageHref(link: { slug: string; isHome: boolean }): string {
  return link.isHome ? "/learn" : `/learn/${link.slug}`;
}

export async function LearningPageView({
  page,
  beforeContent,
  neighbors,
  currentRanks,
}: {
  page: LearningPageRow;
  beforeContent?: React.ReactNode;
  neighbors?: LearningPageNeighbors;
  currentRanks?: LearnerRankSummary[];
}) {
  const translate = await getTranslations("LearningUI.page");
  const readMinutes = estimateReadMinutes(page.bodyMarkdown);
  const headings = extractLearningHeadings(page.bodyMarkdown);
  const showToc = shouldShowLearningToc(headings, readMinutes);

  const ruleRequirements = page.rules.map((rule) =>
    rule.minimumBelt
      ? translate("ruleRequirement", {
          belt: rule.minimumBelt.name,
          discipline: rule.discipline.name,
        })
      : translate("ruleRequirementNoBelt", {
          discipline: rule.discipline.name,
        }),
  );
  const currentRankLabel = currentRanks
    ? formatLearnerRanks(currentRanks, {
        entry: (discipline, belt) =>
          translate("rankEntry", { discipline, belt }),
        entryNoBelt: (discipline) =>
          translate("rankEntryNoBelt", { discipline }),
      })
    : null;

  return (
    <article className="flex flex-col gap-5">
      <PageHeader
        icon={BookOpen}
        title={page.title}
        description={page.summary ?? undefined}
        meta={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="gap-1 font-normal">
              <Clock className="size-3.5" aria-hidden="true" />
              {translate("readTime", { minutes: readMinutes })}
            </Badge>
            {page.rules.length === 0 ? (
              <Badge variant="outline" className="font-normal">
                {translate("allLevels")}
              </Badge>
            ) : (
              page.rules.map((rule, index) => (
                <Badge
                  key={`${rule.disciplineId}-${rule.minimumBeltId ?? "any"}-${index}`}
                  variant="outline"
                  className="gap-1 font-normal"
                  dir="auto"
                >
                  <Lock className="size-3.5" aria-hidden="true" />
                  {rule.minimumBelt
                    ? translate("ruleBadge", {
                        belt: rule.minimumBelt.name,
                        discipline: rule.discipline.name,
                      })
                    : rule.discipline.name}
                </Badge>
              ))
            )}
          </div>
        }
      />
      {page.rules.length > 0 ? (
        <InfoCallout tone="info" title={translate("accessContextTitle")}>
          <div className="flex flex-col gap-1">
            <p>
              {translate("accessContext", {
                requirements: ruleRequirements.join(" · "),
              })}
            </p>
            {currentRankLabel ? (
              <p className="text-xs">
                {translate("yourRank", { rank: currentRankLabel })}
              </p>
            ) : null}
          </div>
        </InfoCallout>
      ) : null}
      {beforeContent}
      {showToc ? (
        <nav
          aria-label={translate("tocLabel")}
          className="bg-muted/30 rounded-xl border p-4 text-sm"
        >
          <p className="mb-2 font-semibold">{translate("tocTitle")}</p>
          <ul className="flex flex-col gap-1">
            {headings.map((heading) => (
              <li
                key={heading.id}
                className={heading.level === 3 ? "ps-4" : undefined}
              >
                <a
                  href={`#${learningHeadingAnchorId(heading.id)}`}
                  className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {page.videoId ? (
        <figure className="flex flex-col gap-1.5">
          <LearningVideo videoId={page.videoId} title={page.title} />
          <figcaption className="text-muted-foreground text-xs">
            {translate("videoCaption", { title: page.title })}
          </figcaption>
        </figure>
      ) : null}
      <MarkdownContent markdown={page.bodyMarkdown} />
      {neighbors && (neighbors.previous || neighbors.next) ? (
        <nav
          aria-label={translate("pageNav")}
          className="border-border/60 flex flex-wrap items-center justify-between gap-3 border-t pt-4"
        >
          {neighbors.previous ? (
            <Button asChild variant="outline" size="sm">
              <Link href={pageHref(neighbors.previous)}>
                <ArrowLeft
                  className="size-4 rtl:rotate-180"
                  aria-hidden="true"
                />
                <span>
                  {translate("previous")}:{" "}
                  <span dir="auto">{neighbors.previous.title}</span>
                </span>
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {neighbors.next ? (
            <Button asChild variant="outline" size="sm" className="ms-auto">
              <Link href={pageHref(neighbors.next)}>
                <span>
                  {translate("next")}:{" "}
                  <span dir="auto">{neighbors.next.title}</span>
                </span>
                <ArrowRight
                  className="size-4 rtl:rotate-180"
                  aria-hidden="true"
                />
              </Link>
            </Button>
          ) : null}
        </nav>
      ) : null}
    </article>
  );
}
