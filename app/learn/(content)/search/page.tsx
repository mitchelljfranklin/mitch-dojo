import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import { searchLearningPages } from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";
import { requireLearningContentEnabled } from "@/lib/learning/enabled";
import { firstQueryParam, normalizeSearchParams } from "@/lib/query-params";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("LearningUI.search");
  return { title: translate("title") };
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function LearningSearchPage({ searchParams }: PageProps) {
  await requireLearningContentEnabled();
  const context = await getLearningContext();
  if (!context) redirect("/learn/login");
  if (!context.activeStudentId) redirect("/learn/account");
  const query = normalizeSearchParams(await searchParams);
  const rawQuery = firstQueryParam(query.q).trim().slice(0, 100);
  const results = rawQuery
    ? await searchLearningPages(context.activeStudentId, rawQuery)
    : [];
  const translate = await getTranslations("LearningUI.search");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={Search}
        title={translate("title")}
        description={translate("description")}
      />
      <form
        action="/learn/search"
        method="get"
        role="search"
        className="flex flex-wrap items-center gap-2"
      >
        <Input
          type="search"
          name="q"
          maxLength={100}
          defaultValue={rawQuery}
          aria-label={translate("label")}
          placeholder={translate("placeholder")}
          className="w-full sm:max-w-sm"
        />
        <Button type="submit" size="sm" variant="outline">
          <Search className="size-4" aria-hidden="true" />
          {translate("submit")}
        </Button>
      </form>
      {!rawQuery ? (
        <p className="text-muted-foreground text-sm">
          {translate("emptyQuery")}
        </p>
      ) : results.length === 0 ? (
        <EmptyState
          compact
          icon="documents"
          title={translate("emptyTitle")}
          description={translate("emptyHint")}
        />
      ) : (
        <>
          <p className="text-muted-foreground text-sm" dir="auto">
            {translate("resultsCount", {
              count: results.length,
              query: rawQuery,
            })}
          </p>
          <ul className="divide-border/70 divide-y rounded-lg border">
            {results.map((result) => (
              <li key={result.id} className="flex flex-col gap-1 p-4">
                <Link
                  href={result.isHome ? "/learn" : `/learn/${result.slug}`}
                  variant="unstyled"
                  className="focus-visible:ring-ring/50 w-fit rounded-sm text-sm font-medium outline-none hover:underline focus-visible:ring-2"
                  dir="auto"
                >
                  {result.title}
                </Link>
                {result.excerpt ? (
                  <p
                    className="text-muted-foreground text-sm break-words"
                    dir="auto"
                  >
                    {result.excerpt}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
