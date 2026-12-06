import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  moveLearningPageAction,
  setLearningHomePageAction,
} from "@/lib/actions/learning";
import type { AdminLearningPage } from "@/lib/db/learning";

function MoveButton({
  pageId,
  direction,
  label,
}: {
  pageId: string;
  direction: "up" | "down";
  label: string;
}) {
  return (
    <form action={moveLearningPageAction}>
      <input type="hidden" name="pageId" value={pageId} />
      <input type="hidden" name="direction" value={direction} />
      <Button
        type="submit"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
      >
        {label}
      </Button>
    </form>
  );
}

type TreeLabels = {
  published: string;
  draft: string;
  group: string;
  page: string;
  schedule: string;
  home: string;
  hiddenMenu: string;
  rules: (count: number) => string;
  up: string;
  down: string;
  setHome: string;
  addChild: string;
};

function TreeRows({
  pages,
  parentId,
  depth,
  canManage,
  labels,
}: {
  pages: AdminLearningPage[];
  parentId: string | null;
  depth: number;
  canManage: boolean;
  labels: TreeLabels;
}) {
  const children = pages
    .filter((page) => page.parentId === parentId)
    .sort((a, b) =>
      a.sortOrder === b.sortOrder
        ? a.title.localeCompare(b.title)
        : a.sortOrder - b.sortOrder,
    );
  if (children.length === 0) return null;

  return (
    <ul className="flex flex-col gap-1">
      {children.map((page) => (
        <li key={page.id}>
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2"
            style={{ marginLeft: depth * 20 }}
          >
            <div className="flex min-w-0 flex-col gap-1">
              <Link
                href={`/admin/learning/${page.id}`}
                className="truncate text-sm font-medium hover:underline"
              >
                {page.title}
              </Link>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant={
                    page.status === "PUBLISHED" ? "secondary" : "outline"
                  }
                >
                  {page.status === "PUBLISHED"
                    ? labels.published
                    : labels.draft}
                </Badge>
                <Badge variant="outline">
                  {page.kind === "GROUP"
                    ? labels.group
                    : page.kind === "SCHEDULE"
                      ? labels.schedule
                      : labels.page}
                </Badge>
                {page.isHome ? <Badge>{labels.home}</Badge> : null}
                {!page.showInMenu ? (
                  <Badge variant="outline">{labels.hiddenMenu}</Badge>
                ) : null}
                {page.rules.length > 0 ? (
                  <Badge variant="outline">
                    {labels.rules(page.rules.length)}
                  </Badge>
                ) : null}
              </div>
            </div>
            {canManage ? (
              <div className="flex flex-wrap items-center gap-1">
                <MoveButton pageId={page.id} direction="up" label={labels.up} />
                <MoveButton
                  pageId={page.id}
                  direction="down"
                  label={labels.down}
                />
                <form action={setLearningHomePageAction}>
                  <input type="hidden" name="pageId" value={page.id} />
                  <Button
                    type="submit"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    disabled={
                      page.kind !== "CONTENT" || page.status !== "PUBLISHED"
                    }
                  >
                    {labels.setHome}
                  </Button>
                </form>
                <Button
                  asChild
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                >
                  <Link
                    href={`/admin/learning?parentId=${page.id}#new-page`}
                    aria-label={`${labels.addChild}: ${page.title}`}
                  >
                    {labels.addChild}
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
          <TreeRows
            pages={pages}
            parentId={page.id}
            depth={depth + 1}
            canManage={canManage}
            labels={labels}
          />
        </li>
      ))}
    </ul>
  );
}

export async function LearningPageTree({
  pages,
  canManage,
}: {
  pages: AdminLearningPage[];
  canManage: boolean;
}) {
  const translate = await getTranslations("AdminLearning");
  if (pages.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">{translate("empty")}</p>
    );
  }
  const labels: TreeLabels = {
    published: translate("publishedBadge"),
    draft: translate("draftBadge"),
    group: translate("groupBadge"),
    page: translate("pageBadge"),
    schedule: translate("scheduleBadge"),
    home: translate("homeBadge"),
    hiddenMenu: translate("hiddenMenu"),
    rules: (count) =>
      count === 1
        ? translate("ruleCountOne", { count })
        : translate("ruleCount", { count }),
    up: translate("moveUp"),
    down: translate("moveDown"),
    setHome: translate("setHome"),
    addChild: translate("addChild"),
  };
  return (
    <TreeRows
      pages={pages}
      parentId={null}
      depth={0}
      canManage={canManage}
      labels={labels}
    />
  );
}
