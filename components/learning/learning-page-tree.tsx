"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Eye,
  House,
  Pencil,
  Plus,
} from "lucide-react";

import { EmptyState } from "@/components/empty-state";
import { focusNewLearningPageForm } from "@/components/learning/new-page-focus";
import { Link } from "@/components/ui/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  moveLearningPageAction,
  setLearningHomePageAction,
} from "@/lib/actions/learning";
import { cn } from "@/lib/utils";

export type LearningTreePage = {
  id: string;
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  title: string;
  parentId: string | null;
  sortOrder: number;
  status: "DRAFT" | "PUBLISHED";
  isHome: boolean;
  showInMenu: boolean;
  ruleCount: number;
  grantCount: number;
};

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
      <SubmitButton
        type="submit"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        icon={
          direction === "up" ? (
            <ArrowUp className="size-3.5" aria-hidden="true" />
          ) : (
            <ArrowDown className="size-3.5" aria-hidden="true" />
          )
        }
      >
        {label}
      </SubmitButton>
    </form>
  );
}

function TreeRows({
  pages,
  parentId,
  depth,
  canManage,
  canAuthor,
  expanded,
  toggleExpanded,
}: {
  pages: LearningTreePage[];
  parentId: string | null;
  depth: number;
  canManage: boolean;
  canAuthor: boolean;
  expanded: Record<string, boolean>;
  toggleExpanded: (pageId: string) => void;
}) {
  const translate = useTranslations("AdminLearning");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const children = pages
    .filter((page) => page.parentId === parentId)
    .sort((a, b) =>
      a.sortOrder === b.sortOrder
        ? a.title.localeCompare(b.title)
        : a.sortOrder - b.sortOrder,
    );
  if (children.length === 0) return null;

  const currentParentId =
    pathname === "/admin/learning" ? searchParams.get("parentId") : null;

  return (
    <ul
      className={
        depth > 0 ? "flex flex-col gap-1 border-s ps-4" : "flex flex-col gap-1"
      }
    >
      {children.map((page) => {
        const hasChildren = pages.some((child) => child.parentId === page.id);
        const isExpanded = expanded[page.id] === true;
        const canEdit = canManage || (canAuthor && page.status === "DRAFT");
        const rulesLabel =
          page.ruleCount === 1
            ? translate("ruleCountOne", { count: page.ruleCount })
            : translate("ruleCount", { count: page.ruleCount });
        const grantsLabel =
          page.grantCount === 1
            ? translate("grantCountOne", { count: page.grantCount })
            : translate("grantCount", { count: page.grantCount });
        return (
          <li key={page.id}>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
              <div className="flex min-w-0 items-start gap-1">
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={() => toggleExpanded(page.id)}
                    aria-expanded={isExpanded}
                    aria-controls={`tree-children-${page.id}`}
                    aria-label={`${translate(
                      isExpanded ? "collapse" : "expand",
                    )}: ${page.title}`}
                    className="focus-visible:ring-ring/50 text-muted-foreground hover:bg-muted hover:text-foreground mt-0.5 grid size-6 shrink-0 place-items-center rounded-md outline-none focus-visible:ring-2"
                  >
                    <ChevronRight
                      className={cn(
                        "size-4 transition-transform",
                        isExpanded ? "rotate-90" : "rtl:rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <span className="size-6 shrink-0" aria-hidden="true" />
                )}
                <div className="flex min-w-0 flex-col gap-1">
                  <Link
                    href={`/admin/learning/${page.id}`}
                    variant="unstyled"
                    className="truncate text-sm font-medium hover:underline"
                    dir="auto"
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
                        ? translate("publishedBadge")
                        : translate("draftBadge")}
                    </Badge>
                    <Badge variant="outline">
                      {page.kind === "GROUP"
                        ? translate("groupBadge")
                        : page.kind === "SCHEDULE"
                          ? translate("scheduleBadge")
                          : translate("pageBadge")}
                    </Badge>
                    {page.isHome ? (
                      <Badge>{translate("homeBadge")}</Badge>
                    ) : null}
                    {!page.showInMenu ? (
                      <Badge variant="outline">{translate("hiddenMenu")}</Badge>
                    ) : null}
                    {page.ruleCount > 0 ? (
                      <Badge variant="outline">{rulesLabel}</Badge>
                    ) : null}
                    {page.grantCount > 0 ? (
                      <Badge variant="secondary" className="tabular-nums">
                        {grantsLabel}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                >
                  <Link
                    href={`/admin/learning/${page.id}`}
                    variant="unstyled"
                    aria-label={`${translate(
                      canEdit ? "edit" : "view",
                    )}: ${page.title}`}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    {translate(canEdit ? "edit" : "view")}
                  </Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                >
                  <Link
                    href={`/admin/learning/preview/${page.id}`}
                    variant="unstyled"
                    aria-label={`${translate("preview")}: ${page.title}`}
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    {translate("preview")}
                  </Link>
                </Button>
                {canManage ? (
                  <>
                    <MoveButton
                      pageId={page.id}
                      direction="up"
                      label={translate("moveUp")}
                    />
                    <MoveButton
                      pageId={page.id}
                      direction="down"
                      label={translate("moveDown")}
                    />
                    {page.kind === "CONTENT" &&
                    page.status === "PUBLISHED" &&
                    !page.isHome ? (
                      <form action={setLearningHomePageAction}>
                        <input type="hidden" name="pageId" value={page.id} />
                        <SubmitButton
                          type="submit"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          icon={
                            <House className="size-3.5" aria-hidden="true" />
                          }
                        >
                          {translate("setHome")}
                        </SubmitButton>
                      </form>
                    ) : null}
                    {page.kind !== "SCHEDULE" ? (
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                      >
                        <Link
                          href={`/admin/learning?parentId=${page.id}#new-page`}
                          variant="unstyled"
                          aria-label={`${translate("addChild")}: ${page.title}`}
                          onClick={(event) => {
                            if (
                              currentParentId === page.id &&
                              !event.metaKey &&
                              !event.ctrlKey &&
                              !event.shiftKey &&
                              !event.altKey
                            ) {
                              event.preventDefault();
                              focusNewLearningPageForm();
                            }
                          }}
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                          {translate("addChild")}
                        </Link>
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
            {hasChildren ? (
              <div id={`tree-children-${page.id}`} hidden={!isExpanded}>
                {isExpanded ? (
                  <TreeRows
                    pages={pages}
                    parentId={page.id}
                    depth={depth + 1}
                    canManage={canManage}
                    canAuthor={canAuthor}
                    expanded={expanded}
                    toggleExpanded={toggleExpanded}
                  />
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function LearningPageTree({
  pages,
  canManage,
  canAuthor,
  persistenceKey,
}: {
  pages: LearningTreePage[];
  canManage: boolean;
  canAuthor: boolean;
  persistenceKey: string;
}) {
  const translate = useTranslations("AdminLearning");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [restored, setRestored] = useState(false);
  const parentIds = useMemo(
    () =>
      pages
        .filter((page) => pages.some((child) => child.parentId === page.id))
        .map((page) => page.id),
    [pages],
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(persistenceKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const next: Record<string, boolean> = {};
          for (const id of parentIds) {
            if ((parsed as Record<string, unknown>)[id] === true) {
              next[id] = true;
            }
          }
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setExpanded(next);
        }
      }
    } catch {
      // Ignore unavailable/corrupt local storage and stay collapsed.
    }
    setRestored(true);
  }, [parentIds, persistenceKey]);

  useEffect(() => {
    if (!restored) return;
    try {
      if (Object.keys(expanded).length === 0) {
        window.localStorage.removeItem(persistenceKey);
      } else {
        window.localStorage.setItem(persistenceKey, JSON.stringify(expanded));
      }
    } catch {
      // Persistence is best-effort.
    }
  }, [expanded, persistenceKey, restored]);

  function toggleExpanded(pageId: string) {
    setExpanded((current) => {
      const next = { ...current };
      if (next[pageId]) delete next[pageId];
      else next[pageId] = true;
      return next;
    });
  }

  function setAllExpanded(value: boolean) {
    if (!value) {
      setExpanded({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const id of parentIds) next[id] = true;
    setExpanded(next);
  }

  if (pages.length === 0) {
    return (
      <EmptyState
        compact
        icon="documents"
        title={translate("empty")}
        description=""
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {parentIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => setAllExpanded(true)}
          >
            {translate("expandAll")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => setAllExpanded(false)}
          >
            {translate("collapseAll")}
          </Button>
        </div>
      ) : null}
      <TreeRows
        pages={pages}
        parentId={null}
        depth={0}
        canManage={canManage}
        canAuthor={canAuthor}
        expanded={expanded}
        toggleExpanded={toggleExpanded}
      />
    </div>
  );
}
