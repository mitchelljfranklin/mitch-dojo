import { cache } from "react";

import { prisma } from "@/lib/prisma";
import type { StudentStatus } from "../../prisma/generated/prisma/client";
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
  assessRulesForRanks,
  findBlockingAncestor,
  type BlockingAncestor,
  type PreviewRuleAssessment,
} from "@/lib/learning/explain";
import {
  evaluateLearningSetupState,
  type LearningSetupState,
} from "@/lib/learning/setup";
import {
  searchLearningContent,
  type LearningSearchResult,
} from "@/lib/learning/search";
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

  const hasPublishedSchedule = pages.some(
    (page) => page.kind === "SCHEDULE" && page.status === "PUBLISHED",
  );
  const linkedScheduleStudents = hasPublishedSchedule
    ? await prisma.student.count({
        where: {
          status: { in: ["ACTIVE", "TRIAL"] },
          disciplines: { some: {} },
          locations: { some: {} },
        },
      })
    : undefined;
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
    { linkedScheduleStudents },
  );
}

export async function getLearningSetupState(): Promise<LearningSetupState> {
  const now = new Date();
  const [pages, linkedStudent, activeLearnerAccounts, pendingInvites] =
    await Promise.all([
      prisma.learningPage.findMany({
        select: { kind: true, status: true, isHome: true },
      }),
      prisma.student.count({
        where: {
          status: { in: ["ACTIVE", "TRIAL"] },
          disciplines: { some: {} },
          locations: { some: {} },
        },
      }),
      prisma.learnerAccount.count({
        where: {
          disabled: false,
          OR: [
            {
              students: {
                some: {
                  student: { is: { status: { in: ["ACTIVE", "TRIAL"] } } },
                },
              },
            },
            {
              households: {
                some: {
                  household: {
                    is: {
                      students: {
                        some: { status: { in: ["ACTIVE", "TRIAL"] } },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      }),
      prisma.learnerInvite.count({
        where: {
          acceptedAt: null,
          expiresAt: { gt: now },
          OR: [
            {
              student: { is: { status: { in: ["ACTIVE", "TRIAL"] } } },
            },
            {
              household: {
                is: {
                  students: { some: { status: { in: ["ACTIVE", "TRIAL"] } } },
                },
              },
            },
          ],
        },
      }),
    ]);
  return evaluateLearningSetupState({
    publishedContent: pages.filter(
      (page) => page.kind === "CONTENT" && page.status === "PUBLISHED",
    ).length,
    home: pages.filter(
      (page) =>
        page.kind === "CONTENT" && page.status === "PUBLISHED" && page.isHome,
    ).length,
    publishedSchedule: pages.filter(
      (page) => page.kind === "SCHEDULE" && page.status === "PUBLISHED",
    ).length,
    linkedStudent,
    activeLearnerAccounts,
    pendingInvites,
  });
}

export async function hasLearningSchedulePage(
  excludePageId?: string,
): Promise<boolean> {
  const existing = await prisma.learningPage.findFirst({
    where: {
      kind: "SCHEDULE",
      ...(excludePageId ? { id: { not: excludePageId } } : {}),
    },
    select: { id: true },
  });
  return Boolean(existing);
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

export type LearningPageRevisionSummary = {
  id: string;
  revision: number;
  title: string;
  createdByName: string | null;
  createdAt: Date;
};

export async function listLearningPageRevisions(
  pageId: string,
  limit = 20,
): Promise<LearningPageRevisionSummary[]> {
  const rows = await prisma.learningPageRevision.findMany({
    where: { pageId },
    orderBy: { revision: "desc" },
    take: limit,
    select: {
      id: true,
      revision: true,
      title: true,
      createdAt: true,
      createdBy: { select: { name: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    revision: row.revision,
    title: row.title,
    createdByName: row.createdBy?.name ?? null,
    createdAt: row.createdAt,
  }));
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

function previewRanksFor(
  rankMap: ReadonlyMap<string, LearnerRank>,
  disciplineNames: ReadonlyMap<string, string>,
): PreviewStudentRank[] {
  return [...rankMap.values()]
    .filter((rank) => rank.enrolled)
    .map((rank) => ({
      disciplineName:
        disciplineNames.get(rank.disciplineId) ?? rank.disciplineId,
      beltName: rank.currentBeltName,
    }))
    .sort((a, b) => a.disciplineName.localeCompare(b.disciplineName));
}

// One batched query set powers the preview page: roster + ranks + access state
// for every active/trial student, so roster size never multiplies queries.
export async function getLearningPreviewRoster(targetPageId: string): Promise<{
  students: PreviewStudent[];
  accessByStudentId: Map<string, LearningAccess>;
}> {
  const [students, disciplines, pages] = await Promise.all([
    prisma.student.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: { id: true, firstName: true, lastName: true },
    }),
    prisma.discipline.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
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
  ]);
  const studentIds = students.map((student) => student.id);
  const [ranksByStudent, grants] = await Promise.all([
    getLearnerRanksForStudents(studentIds),
    prisma.learningPageStudentAccess.findMany({
      where: { studentId: { in: studentIds } },
      select: { studentId: true, pageId: true },
    }),
  ]);
  const disciplineNames = new Map(
    disciplines.map((discipline) => [discipline.id, discipline.name]),
  );
  const grantsByStudent = new Map<string, Set<string>>();
  for (const grant of grants) {
    let pageIds = grantsByStudent.get(grant.studentId);
    if (!pageIds) {
      pageIds = new Set();
      grantsByStudent.set(grant.studentId, pageIds);
    }
    pageIds.add(grant.pageId);
  }

  const accessByStudentId = new Map<string, LearningAccess>();
  for (const student of students) {
    const ranks = ranksByStudent.get(student.id) ?? new Map();
    const grantedPageIds = grantsByStudent.get(student.id) ?? new Set();
    const effective = computeEffectiveAccesses(pages, ranks, grantedPageIds);
    accessByStudentId.set(student.id, effective.get(targetPageId) ?? HIDDEN);
  }

  return {
    students: students.map((student) => ({
      ...student,
      ranks: previewRanksFor(
        ranksByStudent.get(student.id) ?? new Map(),
        disciplineNames,
      ),
    })),
    accessByStudentId,
  };
}

// Single-dojo scale: the grant picker returns every active/trial student with
// display context (and email only when the caller has students:view) and
// filters in the browser, so nobody silently falls off a cap.
export type LearningGrantStudent = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  status: StudentStatus;
  disciplines: string[];
};

export async function listLearningGrantStudents(options?: {
  includeEmail?: boolean;
  includeStudentIds?: readonly string[];
}): Promise<LearningGrantStudent[]> {
  const includeEmail = options?.includeEmail ?? false;
  const includeStudentIds = options?.includeStudentIds ?? [];
  const activeStatuses: StudentStatus[] = ["ACTIVE", "TRIAL"];
  const students = await prisma.student.findMany({
    where: {
      OR: [
        { status: { in: activeStatuses } },
        ...(includeStudentIds.length > 0
          ? [{ id: { in: [...includeStudentIds] } }]
          : []),
      ],
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      status: true,
      disciplines: {
        orderBy: { discipline: { name: "asc" } },
        select: { discipline: { select: { name: true } } },
      },
    },
  });
  return students.map((student) => ({
    id: student.id,
    firstName: student.firstName,
    lastName: student.lastName,
    email: includeEmail ? student.email : null,
    status: student.status,
    disciplines: student.disciplines.map((link) => link.discipline.name),
  }));
}

// --------------- learner access ---------------

async function getLearnerRanksForStudents(
  studentIds: readonly string[],
): Promise<Map<string, Map<string, LearnerRank>>> {
  if (studentIds.length === 0) return new Map();
  const [disciplineLinks, belts] = await Promise.all([
    prisma.studentDiscipline.findMany({
      where: { studentId: { in: [...studentIds] } },
      select: { studentId: true, disciplineId: true },
    }),
    prisma.studentBelt.findMany({
      where: { studentId: { in: [...studentIds] } },
      orderBy: [{ awardedAt: "desc" }, { beltRangeEntry: { order: "desc" } }],
      select: {
        studentId: true,
        beltName: true,
        beltRangeEntry: {
          select: { disciplineId: true, name: true, order: true },
        },
      },
    }),
  ]);

  const ranksByStudent = new Map<string, Map<string, LearnerRank>>();
  const ranksFor = (studentId: string) => {
    let ranks = ranksByStudent.get(studentId);
    if (!ranks) {
      ranks = new Map();
      ranksByStudent.set(studentId, ranks);
    }
    return ranks;
  };

  for (const link of disciplineLinks) {
    ranksFor(link.studentId).set(link.disciplineId, {
      disciplineId: link.disciplineId,
      enrolled: true,
      currentOrder: null,
      currentBeltName: null,
    });
  }

  for (const belt of belts) {
    const entry = belt.beltRangeEntry;
    if (!entry) continue;
    // Historical belt rows keep their snapshot name/colour, but only an
    // active StudentDiscipline link counts as enrollment for access gating.
    const existing = ranksByStudent
      .get(belt.studentId)
      ?.get(entry.disciplineId);
    if (!existing) continue;
    if (existing.currentOrder === null) {
      existing.currentOrder = entry.order;
      existing.currentBeltName = entry.name;
    }
  }

  return ranksByStudent;
}

export const getLearnerRanks = cache(
  async (studentId: string): Promise<Map<string, LearnerRank>> => {
    const ranksByStudent = await getLearnerRanksForStudents([studentId]);
    return ranksByStudent.get(studentId) ?? new Map();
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
  ranks: Map<string, LearnerRank>;
  grantedPageIds: Set<string>;
};

function computeEffectiveAccesses(
  pages: readonly AccessPageRow[],
  ranks: ReadonlyMap<string, LearnerRank>,
  grantedPageIds: ReadonlySet<string>,
): Map<string, LearningAccess> {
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
  return effective;
}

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
    const effective = computeEffectiveAccesses(pages, ranks, grantedPageIds);

    return { pages, effective, ranks, grantedPageIds };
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

export type LearningAccessExplanation = {
  state: LearningAccess["state"];
  required: LearningAccess["required"];
  isDraft: boolean;
  granted: boolean;
  rules: PreviewRuleAssessment[];
  blockingAncestor: BlockingAncestor | null;
};

export async function getLearningAccessExplanation(
  studentId: string,
  pageId: string,
): Promise<LearningAccessExplanation | null> {
  const snapshot = await getLearningAccessSnapshot(studentId);
  const page = snapshot.pages.find((candidate) => candidate.id === pageId);
  if (!page) return null;
  const effective = snapshot.effective.get(pageId) ?? HIDDEN;
  const pageMap = new Map(
    snapshot.pages.map((candidate) => [
      candidate.id,
      {
        id: candidate.id,
        parentId: candidate.parentId,
        title: candidate.title,
      },
    ]),
  );
  return {
    state: effective.state,
    required: effective.required,
    isDraft: page.status === "DRAFT",
    granted: snapshot.grantedPageIds.has(pageId),
    rules: assessRulesForRanks(mapRules(page.rules), snapshot.ranks),
    blockingAncestor: findBlockingAncestor(pageId, pageMap, snapshot.effective),
  };
}

export type PreviewStudentRank = {
  disciplineName: string;
  beltName: string | null;
};

export type PreviewStudent = {
  id: string;
  firstName: string;
  lastName: string;
  ranks: PreviewStudentRank[];
};

export async function searchLearningPages(
  studentId: string,
  rawQuery: string,
): Promise<LearningSearchResult[]> {
  const query = rawQuery.trim();
  if (!query) return [];
  const snapshot = await getLearningAccessSnapshot(studentId);
  const visible = snapshot.pages.filter(
    (page) =>
      page.kind === "CONTENT" &&
      page.status === "PUBLISHED" &&
      page.slug !== null &&
      snapshot.effective.get(page.id)?.state === "VISIBLE",
  );
  if (visible.length === 0) return [];

  const rows = await prisma.learningPage.findMany({
    where: { id: { in: visible.map((page) => page.id) } },
    select: { id: true, bodyMarkdown: true },
  });
  const bodies = new Map(
    rows.map((row) => [row.id, row.bodyMarkdown] as const),
  );
  return searchLearningContent(
    visible.map((page) => ({
      id: page.id,
      title: page.title,
      menuLabel: page.menuLabel,
      summary: page.summary,
      slug: page.slug as string,
      isHome: page.isHome,
      bodyMarkdown: bodies.get(page.id) ?? "",
    })),
    query,
  );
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

// Previous/next among the current page's visible, unlocked content pages in
// rendered menu order. Uses the menu itself so unlisted (showInMenu=false)
// pages are skipped and children promoted out of the home page are included
// exactly where the learner sees them.
export async function getLearningPageNeighbors(
  studentId: string,
  pageId: string,
): Promise<LearningPageNeighbors> {
  const menu = await getLearningMenu(studentId);
  const pages = flattenVisibleContent(menu).filter(
    (node) => node.slug !== null,
  );
  const index = pages.findIndex((node) => node.id === pageId);
  if (index === -1) return { previous: null, next: null };

  const toLink = (node: (typeof pages)[number]): LearningPageLink => ({
    id: node.id,
    title: node.title,
    slug: node.slug as string,
    isHome: false,
  });

  return {
    previous: index > 0 ? toLink(pages[index - 1]) : null,
    next: index < pages.length - 1 ? toLink(pages[index + 1]) : null,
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
