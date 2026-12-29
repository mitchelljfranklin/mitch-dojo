import { LEARNING_MAX_TREE_DEPTH } from "./tree";

// Pure menu-health checks for the learning page tree. The data layer supplies
// a flat page list; the admin panel and tests share this evaluation.
export type LearningHealthPage = {
  id: string;
  title: string;
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  status: "DRAFT" | "PUBLISHED";
  parentId: string | null;
  isHome: boolean;
  ruleHasMissingBelt?: boolean;
};

export type LearningHealthIssueCode =
  | "publishedUnderDraft"
  | "emptyGroup"
  | "depth"
  | "duplicateSchedule"
  | "homeMissing"
  | "homeUnpublished"
  | "missingRuleBelt"
  | "scheduleNoLinkedStudents";

export type LearningHealthOptions = {
  linkedScheduleStudents?: number;
};

export type LearningHealthIssue = {
  code: LearningHealthIssueCode;
  pageId: string | null;
  title: string | null;
  fixHref?: string;
  offendingPages?: { id: string; title: string }[];
};

const MAX_DEPTH = LEARNING_MAX_TREE_DEPTH;

function pagesById(pages: LearningHealthPage[]) {
  return new Map(pages.map((page) => [page.id, page]));
}

function hasDraftAncestor(
  page: LearningHealthPage,
  byId: Map<string, LearningHealthPage>,
): boolean {
  let current = page;
  const seen = new Set<string>([page.id]);

  while (current.parentId) {
    const parent = byId.get(current.parentId);
    if (!parent || seen.has(parent.id)) return false;
    if (parent.status === "DRAFT") return true;
    seen.add(parent.id);
    current = parent;
  }
  return false;
}

function depthOf(
  page: LearningHealthPage,
  byId: Map<string, LearningHealthPage>,
): number {
  let depth = 1;
  let current = page;
  const seen = new Set<string>([page.id]);

  while (current.parentId) {
    const parent = byId.get(current.parentId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    depth += 1;
    current = parent;
  }
  return depth;
}

export function evaluateLearningHealth(
  pages: readonly LearningHealthPage[],
  options: LearningHealthOptions = {},
): LearningHealthIssue[] {
  const byId = pagesById([...pages]);
  const children = new Map<string, LearningHealthPage[]>();
  for (const page of pages) {
    if (!page.parentId) continue;
    const siblings = children.get(page.parentId) ?? [];
    siblings.push(page);
    children.set(page.parentId, siblings);
  }

  const issues: LearningHealthIssue[] = [];

  for (const page of pages) {
    if (page.status === "PUBLISHED" && hasDraftAncestor(page, byId)) {
      issues.push({
        code: "publishedUnderDraft",
        pageId: page.id,
        title: page.title,
        fixHref: `/admin/learning/${page.id}`,
      });
    }

    if (
      page.kind === "GROUP" &&
      page.status === "PUBLISHED" &&
      (children.get(page.id)?.length ?? 0) === 0
    ) {
      issues.push({
        code: "emptyGroup",
        pageId: page.id,
        title: page.title,
        fixHref: `/admin/learning?parentId=${page.id}#new-page`,
      });
    }

    if (depthOf(page, byId) > MAX_DEPTH) {
      issues.push({
        code: "depth",
        pageId: page.id,
        title: page.title,
        fixHref: `/admin/learning/${page.id}`,
      });
    }

    if (page.ruleHasMissingBelt) {
      issues.push({
        code: "missingRuleBelt",
        pageId: page.id,
        title: page.title,
        fixHref: `/admin/learning/${page.id}#rules`,
      });
    }
  }

  const schedulePages = pages.filter((page) => page.kind === "SCHEDULE");
  if (schedulePages.length > 1) {
    issues.push({
      code: "duplicateSchedule",
      pageId: null,
      title: null,
      fixHref: `/admin/learning/${schedulePages[0]!.id}`,
      offendingPages: schedulePages.map((page) => ({
        id: page.id,
        title: page.title,
      })),
    });
  } else if (
    schedulePages.length === 1 &&
    schedulePages[0]?.status === "PUBLISHED" &&
    options.linkedScheduleStudents === 0
  ) {
    const schedule = schedulePages[0];
    issues.push({
      code: "scheduleNoLinkedStudents",
      pageId: schedule.id,
      title: schedule.title,
      fixHref: "/students",
    });
  }

  const home = pages.find((page) => page.isHome);
  if (!home) {
    issues.push({
      code: "homeMissing",
      pageId: null,
      title: null,
      fixHref: "/admin/learning#page-tree",
    });
  } else if (home.status !== "PUBLISHED" || home.kind !== "CONTENT") {
    issues.push({
      code: "homeUnpublished",
      pageId: home.id,
      title: home.title,
      fixHref: `/admin/learning/${home.id}`,
    });
  }

  return issues;
}
