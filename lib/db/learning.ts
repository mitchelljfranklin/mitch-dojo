import { cache } from "react";

import { prisma } from "@/lib/prisma";
import { slugifyLearningTitle } from "@/lib/learning/slug";
import {
  evaluateLearningHealth,
  type LearningHealthIssue,
} from "@/lib/learning/health";
import {
  flattenVisibleContent,
  orderLearningPageOptions,
} from "@/lib/learning/tree";
import {
  HIDDEN,
  VISIBLE,
  evaluateLearningRules,
  resolveEffectiveAccess,
  type LearnerRank,
  type LearningAccess,
  type LearningRule,
} from "@/lib/learning/access";

// Learning content data access. The page tree is the menu; access is evaluated
// from the learner's current belt per discipline plus the page's rule rows.

export async function uniqueLearningSlug(
  title: string,
  excludePageId?: string,
): Promise<string> {
  const base = slugifyLearningTitle(title);
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = await prisma.learningPage.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing || existing.id === excludePageId) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

const rulesInclude = {
  rules: {
    include: {
      discipline: { select: { id: true, name: true } },
      minimumBelt: { select: { id: true, name: true, order: true } },
    },
  },
} as const;

function mapRules(
  rules: {
    discipline: { name: string };
    disciplineId: string;
    minimumBeltId: string | null;
    minimumBelt: { name: string; order: number } | null;
  }[],
): LearningRule[] {
  return rules.map((rule) => ({
    disciplineId: rule.disciplineId,
    disciplineName: rule.discipline.name,
    minimumBeltId: rule.minimumBeltId,
    minimumBeltName: rule.minimumBelt?.name ?? null,
    minimumOrder: rule.minimumBelt?.order ?? null,
  }));
}

export type LearningRuleView = LearningRule & { id: string };

export type AdminLearningPage = {
  id: string;
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  title: string;
  menuLabel: string | null;
  slug: string | null;
  summary: string | null;
  bodyMarkdown: string;
  videoId: string | null;
  parentId: string | null;
  sortOrder: number;
  showInMenu: boolean;
  status: "DRAFT" | "PUBLISHED";
  isHome: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  rules: LearningRuleView[];
  grantedStudentIds: string[];
  childCount: number;
  assetCount: number;
  createdByName: string | null;
  updatedByName: string | null;
};

function mapAdminPage(row: {
  id: string;
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  title: string;
  menuLabel: string | null;
  slug: string | null;
  summary: string | null;
  bodyMarkdown: string;
  videoId: string | null;
  parentId: string | null;
  sortOrder: number;
  showInMenu: boolean;
  status: "DRAFT" | "PUBLISHED";
  isHome: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  rules: {
    id: string;
    disciplineId: string;
    discipline: { name: string };
    minimumBeltId: string | null;
    minimumBelt: { name: string; order: number } | null;
  }[];
  studentGrants: { studentId: string }[];
  _count: { children: number; assets: number };
  createdBy: { name: string } | null;
  updatedBy: { name: string } | null;
}): AdminLearningPage {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    menuLabel: row.menuLabel,
    slug: row.slug,
    summary: row.summary,
    bodyMarkdown: row.bodyMarkdown,
    videoId: row.videoId,
    parentId: row.parentId,
    sortOrder: row.sortOrder,
    showInMenu: row.showInMenu,
    status: row.status,
    isHome: row.isHome,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    rules: row.rules.map((rule) => ({
      id: rule.id,
      disciplineId: rule.disciplineId,
      disciplineName: rule.discipline.name,
      minimumBeltId: rule.minimumBeltId,
      minimumBeltName: rule.minimumBelt?.name ?? null,
      minimumOrder: rule.minimumBelt?.order ?? null,
    })),
    grantedStudentIds: row.studentGrants.map((grant) => grant.studentId),
    childCount: row._count.children,
    assetCount: row._count.assets,
    createdByName: row.createdBy?.name ?? null,
    updatedByName: row.updatedBy?.name ?? null,
  };
}

const adminInclude = {
  ...rulesInclude,
  studentGrants: { select: { studentId: true } },
  createdBy: { select: { name: true } },
  updatedBy: { select: { name: true } },
  _count: { select: { children: true, assets: true } },
} as const;

export async function listAdminLearningPages(): Promise<AdminLearningPage[]> {
  const rows = await prisma.learningPage.findMany({
    include: adminInclude,
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  return rows.map(mapAdminPage);
}

// Structural menu problems for the admin health panel. Rule belts are checked
// defensively even though restrictive FKs make a missing target unreachable.
export async function getLearningHealth(): Promise<LearningHealthIssue[]> {
  const pages = await prisma.learningPage.findMany({
    select: {
      id: true,
      title: true,
      kind: true,
      status: true,
      parentId: true,
      isHome: true,
      rules: {
        select: {
          minimumBeltId: true,
          minimumBelt: { select: { id: true } },
        },
      },
    },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });

  return evaluateLearningHealth(
    pages.map((page) => ({
      id: page.id,
      title: page.title,
      kind: page.kind,
      status: page.status,
      parentId: page.parentId,
      isHome: page.isHome,
      ruleHasMissingBelt: page.rules.some(
        (rule) => rule.minimumBeltId !== null && rule.minimumBelt === null,
      ),
    })),
  );
}

export async function getAdminLearningPage(
  pageId: string,
): Promise<AdminLearningPage | null> {
  const row = await prisma.learningPage.findUnique({
    where: { id: pageId },
    include: adminInclude,
  });
  return row ? mapAdminPage(row) : null;
}

// Uploaded images that are no longer referenced by the page's Markdown. The
// editor offers an explicit cleanup so an abandoned upload does not linger.
export async function listUnusedLearningAssets(
  pageId: string,
  bodyMarkdown?: string,
) {
  const page =
    bodyMarkdown === undefined
      ? await prisma.learningPage.findUnique({
          where: { id: pageId },
          select: { bodyMarkdown: true },
        })
      : null;
  const markdown = bodyMarkdown ?? page?.bodyMarkdown;
  if (markdown === undefined) return [];

  const assets = await prisma.learningAsset.findMany({
    where: { pageId },
    select: { id: true, storageKey: true, fileName: true },
    orderBy: { createdAt: "asc" },
  });
  return assets.filter(
    (asset) => !markdown.includes(`/api/learning/assets/${asset.id}`),
  );
}

export async function listLearningParentOptions() {
  const pages = await prisma.learningPage.findMany({
    select: {
      id: true,
      title: true,
      parentId: true,
      kind: true,
      sortOrder: true,
    },
  });
  return orderLearningPageOptions(pages);
}

export async function listDisciplinesWithBelts() {
  return prisma.discipline.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      beltRangeEntries: {
        orderBy: { order: "asc" },
        select: { id: true, name: true, order: true },
      },
    },
  });
}

// Single-dojo scale: these pickers return every active/trial student (names
// and ids only) and filter in the browser, so nobody silently falls off a cap.
export async function listPreviewStudents() {
  return prisma.student.findMany({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, firstName: true, lastName: true },
  });
}

export async function listLearningGrantStudents() {
  return prisma.student.findMany({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, firstName: true, lastName: true },
  });
}

// --------------- learner access ---------------

export const getLearnerRanks = cache(
  async (studentId: string): Promise<Map<string, LearnerRank>> => {
    const [disciplineLinks, belts] = await Promise.all([
      prisma.studentDiscipline.findMany({
        where: { studentId },
        select: { disciplineId: true },
      }),
      prisma.studentBelt.findMany({
        where: { studentId },
        orderBy: [{ awardedAt: "desc" }, { beltRangeEntry: { order: "desc" } }],
        select: {
          beltName: true,
          beltRangeEntry: {
            select: { disciplineId: true, name: true, order: true },
          },
        },
      }),
    ]);

    const ranks = new Map<string, LearnerRank>();
    for (const link of disciplineLinks) {
      ranks.set(link.disciplineId, {
        disciplineId: link.disciplineId,
        enrolled: true,
        currentOrder: null,
        currentBeltName: null,
      });
    }

    for (const belt of belts) {
      const entry = belt.beltRangeEntry;
      if (!entry) continue;
      const existing = ranks.get(entry.disciplineId);
      if (!existing) {
        ranks.set(entry.disciplineId, {
          disciplineId: entry.disciplineId,
          enrolled: true,
          currentOrder: entry.order,
          currentBeltName: entry.name,
        });
        continue;
      }
      if (existing.currentOrder === null) {
        existing.currentOrder = entry.order;
        existing.currentBeltName = entry.name;
      }
    }

    return ranks;
  },
);

type AccessPageRow = {
  id: string;
  parentId: string | null;
  status: "DRAFT" | "PUBLISHED";
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  title: string;
  menuLabel: string | null;
  slug: string | null;
  summary: string | null;
  videoId: string | null;
  sortOrder: number;
  showInMenu: boolean;
  isHome: boolean;
  rules: {
    disciplineId: string;
    discipline: { name: string };
    minimumBeltId: string | null;
    minimumBelt: { name: string; order: number } | null;
  }[];
};

// The menu, access checks and asset authorization only need these fields; the
// Markdown body is fetched separately for the page that is actually rendered.
export type LearningPageSummaryRow = AccessPageRow & {
  access: LearningAccess;
};

export type LearningPageRow = LearningPageSummaryRow & {
  bodyMarkdown: string;
};

type AccessSnapshot = {
  pages: AccessPageRow[];
  effective: Map<string, LearningAccess>;
};

export const getLearningAccessSnapshot = cache(
  async (studentId: string): Promise<AccessSnapshot> => {
    const [pages, ranks, grants] = await Promise.all([
      prisma.learningPage.findMany({
        select: {
          id: true,
          parentId: true,
          status: true,
          kind: true,
          title: true,
          menuLabel: true,
          slug: true,
          summary: true,
          videoId: true,
          sortOrder: true,
          showInMenu: true,
          isHome: true,
          ...rulesInclude,
        },
        orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      }),
      getLearnerRanks(studentId),
      prisma.learningPageStudentAccess.findMany({
        where: { studentId },
        select: { pageId: true },
      }),
    ]);
    const grantedPageIds = new Set(grants.map((grant) => grant.pageId));

    const pageMap = new Map(
      pages.map((page) => [
        page.id,
        {
          id: page.id,
          parentId: page.parentId,
          status: page.status,
        },
      ]),
    );
    const own = new Map<string, LearningAccess>();
    for (const page of pages) {
      if (page.status !== "PUBLISHED") {
        own.set(page.id, HIDDEN);
        continue;
      }
      own.set(
        page.id,
        grantedPageIds.has(page.id)
          ? VISIBLE
          : evaluateLearningRules(mapRules(page.rules), ranks),
      );
    }

    const effective = new Map<string, LearningAccess>();
    for (const page of pages) {
      effective.set(page.id, resolveEffectiveAccess(page.id, pageMap, own));
    }

    return { pages, effective };
  },
);

function toPageRow(
  snapshot: AccessSnapshot,
  page: AccessPageRow,
): LearningPageSummaryRow {
  const access = snapshot.effective.get(page.id) ?? HIDDEN;
  return {
    ...page,
    access,
  };
}

async function withBody(row: LearningPageSummaryRow): Promise<LearningPageRow> {
  const page = await prisma.learningPage.findUnique({
    where: { id: row.id },
    select: { bodyMarkdown: true },
  });
  return { ...row, bodyMarkdown: page?.bodyMarkdown ?? "" };
}

export async function getLearningPageBySlug(
  studentId: string,
  slug: string,
): Promise<LearningPageRow | null> {
  const summary = await getLearningPageSummaryBySlug(studentId, slug);
  return summary ? withBody(summary) : null;
}

// Summary-only lookup for metadata and access decisions; avoids loading the
// page body when it will not be rendered.
export async function getLearningPageSummaryBySlug(
  studentId: string,
  slug: string,
): Promise<LearningPageSummaryRow | null> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  const page = snapshot.pages.find(
    (candidate) => candidate.slug === slug && candidate.status === "PUBLISHED",
  );
  return page ? toPageRow(snapshot, page) : null;
}

// The single system page for a kind (currently only SCHEDULE). Draft and
// missing pages return null; callers still check the access state so a hidden
// page 404s and a locked page shows the gate.
export async function getPublishedLearningPageByKind(
  studentId: string,
  kind: "SCHEDULE",
): Promise<LearningPageSummaryRow | null> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  const page = snapshot.pages.find(
    (candidate) => candidate.kind === kind && candidate.status === "PUBLISHED",
  );
  return page ? toPageRow(snapshot, page) : null;
}

export async function getHomeLearningPage(
  studentId: string,
): Promise<LearningPageRow | null> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  const published = snapshot.pages.filter(
    (page) =>
      page.status === "PUBLISHED" && page.kind === "CONTENT" && page.slug,
  );
  const home = published.find((page) => {
    if (!page.isHome) return false;
    const access = snapshot.effective.get(page.id);
    return access?.state === "VISIBLE" || access?.state === "LOCKED";
  });
  if (home) return withBody(toPageRow(snapshot, home));

  const firstVisible = published.find((page) => {
    const access = snapshot.effective.get(page.id);
    return access?.state === "VISIBLE";
  });
  return firstVisible ? withBody(toPageRow(snapshot, firstVisible)) : null;
}

export async function getLearningPageAccess(
  studentId: string,
  pageId: string,
): Promise<LearningAccess> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  return snapshot.effective.get(pageId) ?? HIDDEN;
}

export type LearningPageLink = {
  id: string;
  title: string;
  slug: string;
  isHome: boolean;
};

export type LearningPageNeighbors = {
  previous: LearningPageLink | null;
  next: LearningPageLink | null;
};

function toPageLink(page: {
  id: string;
  title: string;
  slug: string | null;
  isHome: boolean;
}): LearningPageLink | null {
  if (!page.slug) return null;
  return {
    id: page.id,
    title: page.title,
    slug: page.slug,
    isHome: page.isHome,
  };
}

// Previous/next among the current page's visible, unlocked sibling content
// pages, in the same sort order the menu uses.
export async function getLearningPageNeighbors(
  studentId: string,
  pageId: string,
): Promise<LearningPageNeighbors> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  const current = snapshot.pages.find((page) => page.id === pageId);
  if (!current) return { previous: null, next: null };

  const siblings = snapshot.pages
    .filter(
      (page) =>
        page.parentId === current.parentId &&
        page.status === "PUBLISHED" &&
        page.kind === "CONTENT" &&
        page.slug !== null &&
        snapshot.effective.get(page.id)?.state === "VISIBLE",
    )
    .sort((left, right) =>
      left.sortOrder === right.sortOrder
        ? left.title.localeCompare(right.title)
        : left.sortOrder - right.sortOrder,
    );
  const index = siblings.findIndex((page) => page.id === pageId);
  if (index === -1) return { previous: null, next: null };

  return {
    previous: index > 0 ? toPageLink(siblings[index - 1]) : null,
    next: index < siblings.length - 1 ? toPageLink(siblings[index + 1]) : null,
  };
}

// Unlocked content links in visible menu order, for locked pages to point
// learners at material they can open right now.
export async function listUnlockedLearningPages(
  studentId: string,
  limit = 4,
): Promise<LearningPageLink[]> {
  const menu = await getLearningMenu(studentId);
  const links: LearningPageLink[] = [];
  for (const node of flattenVisibleContent(menu)) {
    if (links.length >= limit) break;
    if (!node.slug) continue;
    links.push({
      id: node.id,
      title: node.title,
      slug: node.slug,
      isHome: false,
    });
  }
  return links;
}

export type LearningMenuNode = {
  id: string;
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  title: string;
  label: string;
  slug: string | null;
  summary: string | null;
  state: "VISIBLE" | "LOCKED";
  required: LearningAccess["required"];
  children: LearningMenuNode[];
};

export type LearnerRankSummary = {
  disciplineId: string;
  disciplineName: string;
  beltName: string | null;
};

// The learner's current rank per enrolled discipline, in discipline name order.
export async function getLearnerRankSummaries(
  studentId: string,
): Promise<LearnerRankSummary[]> {
  const [links, ranks] = await Promise.all([
    prisma.studentDiscipline.findMany({
      where: { studentId },
      orderBy: { discipline: { name: "asc" } },
      select: {
        disciplineId: true,
        discipline: { select: { name: true } },
      },
    }),
    getLearnerRanks(studentId),
  ]);
  return links.map((link) => ({
    disciplineId: link.disciplineId,
    disciplineName: link.discipline.name,
    beltName: ranks.get(link.disciplineId)?.currentBeltName ?? null,
  }));
}

export async function getLearningMenu(
  studentId: string,
): Promise<LearningMenuNode[]> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  const included = snapshot.pages.filter((page) => {
    // The home page is reachable through the fixed "Home" link; listing it in
    // the tree as well would show two entries pointing at the same content.
    if (page.status !== "PUBLISHED" || !page.showInMenu || page.isHome) {
      return false;
    }
    const access = snapshot.effective.get(page.id);
    return access?.state === "VISIBLE" || access?.state === "LOCKED";
  });
  const homePageId =
    snapshot.pages.find((page) => page.isHome && page.status === "PUBLISHED")
      ?.id ?? null;

  function build(pages: typeof included): LearningMenuNode[] {
    return [...pages]
      .sort((a, b) =>
        a.sortOrder === b.sortOrder
          ? a.title.localeCompare(b.title)
          : a.sortOrder - b.sortOrder,
      )
      .map((page) => {
        const access = snapshot.effective.get(page.id) ?? HIDDEN;
        const state: "VISIBLE" | "LOCKED" =
          access.state === "LOCKED" ? "LOCKED" : "VISIBLE";
        return {
          id: page.id,
          kind: page.kind,
          title: page.title,
          label: page.menuLabel ?? page.title,
          slug: page.slug,
          summary: page.summary,
          state,
          required: access.required,
          children:
            state === "LOCKED"
              ? []
              : build(included.filter((child) => child.parentId === page.id)),
        };
      })
      .filter(
        (node) =>
          node.kind !== "GROUP" ||
          node.children.length > 0 ||
          node.state === "LOCKED",
      );
  }

  // The home page is not repeated in the tree, but its children still need a
  // place to render, so they become roots. A page whose parent is hidden or
  // unpublished stays hidden even if its own rules pass.
  return build(
    included.filter(
      (page) =>
        page.parentId === null ||
        (homePageId !== null && page.parentId === homePageId),
    ),
  );
}
