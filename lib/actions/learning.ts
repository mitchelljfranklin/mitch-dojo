"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import type { Prisma } from "../../prisma/generated/prisma/client";

import { requireAnyPermission, requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { logAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { getStorage } from "@/lib/storage";
import { getLearnerSession, learnerCookieSecure } from "@/lib/learner-auth";
import { listAccessibleStudents } from "@/lib/db/learners";
import {
  uniqueLearningSlug,
  listUnusedLearningAssets,
  getLearningMenu,
  hasLearningSchedulePage,
} from "@/lib/db/learning";
import { getLearningContext } from "@/lib/learning/context";
import {
  flattenVisibleContent,
  LEARNING_MAX_TREE_DEPTH,
} from "@/lib/learning/tree";
import {
  LEARNING_LAST_PAGE_COOKIE,
  withLearningLastPage,
} from "@/lib/learning/resume";
import { isReservedLearningSlug } from "@/lib/learning/slug";
import { isLearningEnabled } from "@/lib/settings";
import { parseLearnerNext } from "@/lib/learning/next";
import { parseYouTubeVideoId } from "@/lib/learning/video";
import {
  buildLearningPageRevisionSnapshot,
  parseLearningPageRevisionSnapshot,
} from "@/lib/learning/revisions";
import { parseIdParam } from "@/lib/query-params";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
} from "@/lib/prisma-errors";
import {
  learningPageCreateSchema,
  learningPageUpdateSchema,
  learningRulesInputSchema,
  learningStudentGrantInputSchema,
  MAX_LEARNING_BODY_LENGTH,
  type LearningRuleInput,
} from "@/lib/schemas/learning";

export type LearningActionState =
  { ok: true; message: string } | { error: string } | undefined;

const MAX_TREE_DEPTH = LEARNING_MAX_TREE_DEPTH;

async function recordLearningPageRevision(
  tx: Prisma.TransactionClient,
  pageId: string,
  userId: string,
): Promise<void> {
  const page = await tx.learningPage.findUnique({
    where: { id: pageId },
    select: {
      title: true,
      menuLabel: true,
      slug: true,
      summary: true,
      bodyMarkdown: true,
      videoId: true,
      kind: true,
      parentId: true,
      sortOrder: true,
      showInMenu: true,
      rules: { select: { disciplineId: true, minimumBeltId: true } },
      studentGrants: { select: { studentId: true } },
    },
  });
  if (!page) return;
  const latest = await tx.learningPageRevision.findFirst({
    where: { pageId },
    orderBy: { revision: "desc" },
    select: { revision: true },
  });
  const revision = (latest?.revision ?? 0) + 1;
  await tx.learningPageRevision.create({
    data: {
      pageId,
      revision,
      title: page.title,
      snapshot: buildLearningPageRevisionSnapshot(page),
      createdById: userId,
    },
  });
  const oldestKept = revision - 49;
  if (oldestKept > 1) {
    await tx.learningPageRevision.deleteMany({
      where: { pageId, revision: { lt: oldestKept } },
    });
  }
}

async function validateParent(
  pageId: string | null,
  parentId: string | null,
): Promise<"cycle" | "depth" | "scheduleParent" | "missingParent" | null> {
  if (!parentId) return null;
  if (pageId && parentId === pageId) return "cycle";

  let current: {
    id: string;
    parentId: string | null;
    kind: "CONTENT" | "GROUP" | "SCHEDULE";
  } | null = await prisma.learningPage.findUnique({
    where: { id: parentId },
    select: { id: true, parentId: true, kind: true },
  });
  if (!current) return "missingParent";

  let depth = 1;
  while (current) {
    if (current.kind === "SCHEDULE") return "scheduleParent";
    if (!current.parentId) break;
    if (pageId && current.parentId === pageId) return "cycle";

    const nextParentId: string = current.parentId;
    current = await prisma.learningPage.findUnique({
      where: { id: nextParentId },
      select: { id: true, parentId: true, kind: true },
    });
    if (!current) return "missingParent";

    depth += 1;
    if (depth > MAX_TREE_DEPTH) return "depth";
  }

  return depth > MAX_TREE_DEPTH - 1 ? "depth" : null;
}

async function parentDepth(parentId: string | null): Promise<number> {
  let depth = 0;
  let currentId = parentId;
  const seen = new Set<string>();
  while (currentId) {
    if (seen.has(currentId)) return MAX_TREE_DEPTH + 1;
    seen.add(currentId);
    const parent = await prisma.learningPage.findUnique({
      where: { id: currentId },
      select: { parentId: true },
    });
    if (!parent) return MAX_TREE_DEPTH + 1;
    depth += 1;
    currentId = parent.parentId;
    if (depth > MAX_TREE_DEPTH) return depth;
  }
  return depth;
}

async function descendantHeight(pageId: string): Promise<number> {
  let height = 0;
  let frontier = [pageId];
  const seen = new Set([pageId]);
  while (frontier.length > 0 && height <= MAX_TREE_DEPTH) {
    const children = await prisma.learningPage.findMany({
      where: { parentId: { in: frontier } },
      select: { id: true },
    });
    const next = children
      .map((child) => child.id)
      .filter((id) => !seen.has(id));
    if (next.length === 0) break;
    for (const id of next) seen.add(id);
    height += 1;
    frontier = next;
  }
  return height;
}

async function resolveRules(
  raw: string,
): Promise<{ rules: LearningRuleInput[] } | { error: "invalid" | "belt" }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw || "[]");
  } catch {
    return { error: "invalid" };
  }
  const result = learningRulesInputSchema.safeParse(parsed);
  if (!result.success) return { error: "invalid" };

  const unique = new Map<string, LearningRuleInput>();
  for (const rule of result.data) {
    const key = `${rule.disciplineId}:${rule.minimumBeltId ?? ""}`;
    unique.set(key, rule);
  }

  const rules = [...unique.values()];
  for (const rule of rules) {
    const discipline = await prisma.discipline.findUnique({
      where: { id: rule.disciplineId },
      select: { id: true },
    });
    if (!discipline) return { error: "invalid" };
    if (rule.minimumBeltId) {
      const belt = await prisma.beltRangeEntry.findUnique({
        where: { id: rule.minimumBeltId },
        select: { disciplineId: true },
      });
      if (!belt || belt.disciplineId !== rule.disciplineId) {
        return { error: "belt" };
      }
    }
  }
  return { rules };
}

async function resolveSlug(
  kind: "CONTENT" | "GROUP" | "SCHEDULE",
  title: string,
  requested: string,
  pageId?: string,
): Promise<string | null> {
  if (kind !== "CONTENT") return null;
  if (!requested) return uniqueLearningSlug(title, pageId);
  if (isReservedLearningSlug(requested)) {
    throw new Error("SLUG_RESERVED");
  }

  const existing = await prisma.learningPage.findUnique({
    where: { slug: requested },
    select: { id: true },
  });
  if (existing && existing.id !== pageId) {
    const err = new Error("SLUG_TAKEN");
    throw err;
  }
  return requested;
}

export async function createLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requireAnyPermission([
    PERMISSIONS.LEARNING_AUTHOR,
    PERMISSIONS.LEARNING_MANAGE,
  ]);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }

  const parsed = learningPageCreateSchema.safeParse({
    title: formData.get("title"),
    kind: formData.get("kind"),
    parentId: formData.get("parentId"),
  });
  if (!parsed.success) {
    return { error: translate("errors.titleRequired") };
  }

  const parentError = await validateParent(null, parsed.data.parentId);
  if (parentError) {
    return { error: translate(`errors.${parentError}`) };
  }

  if (parsed.data.kind === "SCHEDULE" && (await hasLearningSchedulePage())) {
    return { error: translate("errors.scheduleExists") };
  }

  const slug =
    parsed.data.kind === "CONTENT"
      ? await uniqueLearningSlug(parsed.data.title)
      : null;
  let page: { id: string };
  try {
    page = await prisma.$transaction(async (tx) => {
      const siblingMax = await tx.learningPage.aggregate({
        where: { parentId: parsed.data.parentId },
        _max: { sortOrder: true },
      });
      const created = await tx.learningPage.create({
        data: {
          kind: parsed.data.kind,
          title: parsed.data.title,
          slug,
          parentId: parsed.data.parentId,
          sortOrder: (siblingMax._max.sortOrder ?? -10) + 10,
          createdById: user.id,
          updatedById: user.id,
          status: "DRAFT",
        },
        select: { id: true },
      });
      await recordLearningPageRevision(tx, created.id, user.id);
      return created;
    });
  } catch (error: unknown) {
    if (isPrismaForeignKeyError(error)) {
      return { error: translate("errors.missingParent") };
    }
    throw error;
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.CREATE_LEARNING_PAGE,
    "LearningPage",
    page.id,
    { title: parsed.data.title, kind: parsed.data.kind },
  );

  redirect(`/admin/learning/${page.id}`);
}

export async function updateLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requireAnyPermission([
    PERMISSIONS.LEARNING_AUTHOR,
    PERMISSIONS.LEARNING_MANAGE,
  ]);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );

  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      status: true,
      kind: true,
      title: true,
      _count: { select: { children: true } },
    },
  });
  if (!page) {
    return { error: translate("errors.notFound") };
  }
  if (page.status === "PUBLISHED" && !canManage) {
    return { error: translate("errors.publishedLocked") };
  }

  const parsed = learningPageUpdateSchema.safeParse({
    title: formData.get("title"),
    menuLabel: formData.get("menuLabel"),
    slug: formData.get("slug"),
    summary: formData.get("summary"),
    bodyMarkdown: formData.get("bodyMarkdown"),
    videoUrl: formData.get("videoUrl"),
    kind: formData.get("kind"),
    parentId: formData.get("parentId"),
    sortOrder: formData.get("sortOrder"),
    showInMenu: formData.get("showInMenu") === "on",
    rules: formData.get("rules"),
    studentIds: formData.get("studentIds"),
  });
  if (!parsed.success) {
    return { error: translate("errors.invalid") };
  }

  const parentError = await validateParent(pageId, parsed.data.parentId);
  if (parentError) {
    return { error: translate(`errors.${parentError}`) };
  }
  const totalDepth =
    (await parentDepth(parsed.data.parentId)) +
    1 +
    (await descendantHeight(pageId));
  if (totalDepth > MAX_TREE_DEPTH) {
    return { error: translate("errors.depth") };
  }

  if (parsed.data.kind === "SCHEDULE") {
    if (page._count.children > 0) {
      return { error: translate("errors.hasChildren") };
    }
    if (await hasLearningSchedulePage(pageId)) {
      return { error: translate("errors.scheduleExists") };
    }
  }

  let slug: string | null;
  try {
    slug = await resolveSlug(
      parsed.data.kind,
      parsed.data.title,
      parsed.data.slug,
      pageId,
    );
  } catch (error) {
    return {
      error: translate(
        error instanceof Error && error.message === "SLUG_RESERVED"
          ? "errors.slugReserved"
          : "errors.slugTaken",
      ),
    };
  }

  const resolvedRules = await resolveRules(parsed.data.rules);
  if ("error" in resolvedRules) {
    return { error: translate(`errors.${resolvedRules.error}`) };
  }

  let videoId: string | null = null;
  if (parsed.data.kind === "CONTENT" && parsed.data.videoUrl) {
    videoId = parseYouTubeVideoId(parsed.data.videoUrl);
    if (!videoId) {
      return { error: translate("errors.video") };
    }
  }

  let grantedStudentIds: string[] = [];
  try {
    const parsedGrants = learningStudentGrantInputSchema.safeParse(
      JSON.parse(parsed.data.studentIds || "[]"),
    );
    if (!parsedGrants.success) {
      return { error: translate("errors.invalid") };
    }
    grantedStudentIds = [...new Set(parsedGrants.data)];
  } catch {
    return { error: translate("errors.invalid") };
  }
  if (grantedStudentIds.length > 0) {
    const existingStudents = await prisma.student.findMany({
      where: { id: { in: grantedStudentIds } },
      select: { id: true },
    });
    if (existingStudents.length !== grantedStudentIds.length) {
      return { error: translate("errors.invalid") };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.learningPage.update({
        where: { id: pageId },
        data: {
          title: parsed.data.title,
          menuLabel: parsed.data.menuLabel,
          slug,
          summary: parsed.data.summary,
          bodyMarkdown: parsed.data.bodyMarkdown,
          videoId,
          kind: parsed.data.kind,
          parentId: parsed.data.parentId,
          sortOrder: parsed.data.sortOrder,
          showInMenu: parsed.data.showInMenu,
          ...(parsed.data.kind === "CONTENT" ? {} : { isHome: false }),
          updatedById: user.id,
        },
      });
      await tx.learningPageRule.deleteMany({ where: { pageId } });
      if (resolvedRules.rules.length > 0) {
        await tx.learningPageRule.createMany({
          data: resolvedRules.rules.map((rule) => ({
            pageId,
            disciplineId: rule.disciplineId,
            minimumBeltId: rule.minimumBeltId,
          })),
        });
      }
      await tx.learningPageStudentAccess.deleteMany({ where: { pageId } });
      if (grantedStudentIds.length > 0) {
        await tx.learningPageStudentAccess.createMany({
          data: grantedStudentIds.map((studentId) => ({ pageId, studentId })),
        });
      }
      await recordLearningPageRevision(tx, pageId, user.id);
    });
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { error: translate("errors.notFound") };
    }
    if (isPrismaForeignKeyError(error)) {
      return { error: translate("errors.missingParent") };
    }
    throw error;
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_LEARNING_PAGE,
    "LearningPage",
    pageId,
    {
      title: parsed.data.title,
      grantedStudents: grantedStudentIds.length,
    },
  );

  return { ok: true, message: translate("saved") };
}

export async function restoreLearningPageRevisionAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requireAnyPermission([
    PERMISSIONS.LEARNING_AUTHOR,
    PERMISSIONS.LEARNING_MANAGE,
  ]);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }
  const translateHistory = await getTranslations("AdminLearning.history");
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const pageId = parseIdParam(String(formData.get("pageId") ?? ""));
  const revisionId = parseIdParam(String(formData.get("revisionId") ?? ""));
  if (!pageId || !revisionId) {
    return { error: translate("errors.notFound") };
  }
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      status: true,
      _count: { select: { children: true } },
    },
  });
  if (!page) return { error: translate("errors.notFound") };
  if (page.status === "PUBLISHED" && !canManage) {
    return { error: translate("errors.publishedLocked") };
  }

  const revision = await prisma.learningPageRevision.findFirst({
    where: { id: revisionId, pageId },
    select: { revision: true, snapshot: true },
  });
  if (!revision) return { error: translate("errors.notFound") };
  const snapshot = parseLearningPageRevisionSnapshot(revision.snapshot);
  if (!snapshot) return { error: translate("errors.invalid") };

  const parentError = await validateParent(pageId, snapshot.parentId);
  if (parentError) {
    return { error: translate(`errors.${parentError}`) };
  }
  const totalDepth =
    (await parentDepth(snapshot.parentId)) +
    1 +
    (await descendantHeight(pageId));
  if (totalDepth > MAX_TREE_DEPTH) {
    return { error: translate("errors.depth") };
  }
  if (snapshot.kind === "SCHEDULE") {
    if (page._count.children > 0) {
      return { error: translate("errors.hasChildren") };
    }
    if (await hasLearningSchedulePage(pageId)) {
      return { error: translate("errors.scheduleExists") };
    }
  }

  let slug: string | null;
  try {
    slug = await resolveSlug(
      snapshot.kind,
      snapshot.title,
      snapshot.slug ?? "",
      pageId,
    );
  } catch (error) {
    return {
      error: translate(
        error instanceof Error && error.message === "SLUG_RESERVED"
          ? "errors.slugReserved"
          : "errors.slugTaken",
      ),
    };
  }

  const resolvedRules = await resolveRules(JSON.stringify(snapshot.rules));
  if ("error" in resolvedRules) {
    return { error: translate(`errors.${resolvedRules.error}`) };
  }

  let videoId: string | null = null;
  if (snapshot.kind === "CONTENT" && snapshot.videoId) {
    videoId = parseYouTubeVideoId(snapshot.videoId);
    if (!videoId) return { error: translate("errors.video") };
  }

  const grantedStudentIds = [...new Set(snapshot.studentIds)];
  if (grantedStudentIds.length > 0) {
    const existingStudents = await prisma.student.findMany({
      where: { id: { in: grantedStudentIds } },
      select: { id: true },
    });
    if (existingStudents.length !== grantedStudentIds.length) {
      return { error: translate("errors.invalid") };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.learningPage.update({
        where: { id: pageId },
        data: {
          title: snapshot.title,
          menuLabel: snapshot.menuLabel,
          slug,
          summary: snapshot.summary,
          bodyMarkdown: snapshot.bodyMarkdown,
          videoId,
          kind: snapshot.kind,
          parentId: snapshot.parentId,
          sortOrder: snapshot.sortOrder,
          showInMenu: snapshot.showInMenu,
          ...(snapshot.kind === "CONTENT" ? {} : { isHome: false }),
          updatedById: user.id,
        },
      });
      await tx.learningPageRule.deleteMany({ where: { pageId } });
      if (resolvedRules.rules.length > 0) {
        await tx.learningPageRule.createMany({
          data: resolvedRules.rules.map((rule) => ({
            pageId,
            disciplineId: rule.disciplineId,
            minimumBeltId: rule.minimumBeltId,
          })),
        });
      }
      await tx.learningPageStudentAccess.deleteMany({ where: { pageId } });
      if (grantedStudentIds.length > 0) {
        await tx.learningPageStudentAccess.createMany({
          data: grantedStudentIds.map((studentId) => ({ pageId, studentId })),
        });
      }
      await recordLearningPageRevision(tx, pageId, user.id);
    });
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { error: translate("errors.notFound") };
    }
    if (isPrismaForeignKeyError(error)) {
      return { error: translate("errors.missingParent") };
    }
    throw error;
  }

  await logAudit(
    user.id,
    AUDIT_ACTIONS.UPDATE_LEARNING_PAGE,
    "LearningPage",
    pageId,
    { restoredFromRevision: revision.revision, title: snapshot.title },
  );

  return {
    ok: true,
    message: translateHistory("restored", { revision: revision.revision }),
  };
}

export async function publishLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      title: true,
      kind: true,
      slug: true,
      parent: { select: { status: true } },
    },
  });
  if (!page) return { error: translate("errors.notFound") };
  if (page.parent && page.parent.status !== "PUBLISHED") {
    return { error: translate("errors.parentDraft") };
  }
  if (page.kind === "CONTENT" && !page.slug) {
    return { error: translate("errors.slugRequired") };
  }

  try {
    await prisma.learningPage.update({
      where: { id: pageId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        updatedById: user.id,
      },
    });
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { error: translate("errors.notFound") };
    }
    throw error;
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.PUBLISH_LEARNING_PAGE,
    "LearningPage",
    pageId,
    { title: page.title },
  );
  return { ok: true, message: translate("published") };
}

export async function unpublishLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { title: true },
  });
  if (!page) return { error: translate("errors.notFound") };
  const updated = await prisma.learningPage.updateMany({
    where: { id: pageId },
    data: { status: "DRAFT", isHome: false, updatedById: user.id },
  });
  if (updated.count === 0) return { error: translate("errors.notFound") };
  await logAudit(
    user.id,
    AUDIT_ACTIONS.UNPUBLISH_LEARNING_PAGE,
    "LearningPage",
    pageId,
    { title: page.title },
  );
  return { ok: true, message: translate("unpublished") };
}

export async function cleanupLearningAssetsAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requireAnyPermission([
    PERMISSIONS.LEARNING_AUTHOR,
    PERMISSIONS.LEARNING_MANAGE,
  ]);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const pageId = String(formData.get("pageId") ?? "");

  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { title: true, status: true, bodyMarkdown: true },
  });
  if (!page) return { error: translate("errors.notFound") };
  if (page.status === "PUBLISHED" && !canManage) {
    return { error: translate("errors.publishedLocked") };
  }

  const currentBody = formData.get("bodyMarkdown");
  if (
    typeof currentBody !== "string" ||
    currentBody.length > MAX_LEARNING_BODY_LENGTH
  ) {
    return { error: translate("errors.invalid") };
  }
  const [unusedNow, unusedSaved] = await Promise.all([
    listUnusedLearningAssets(pageId, currentBody),
    listUnusedLearningAssets(pageId, page.bodyMarkdown),
  ]);
  const unusedNowIds = new Set(unusedNow.map((asset) => asset.id));
  const assets = unusedSaved.filter((asset) => unusedNowIds.has(asset.id));
  if (assets.length === 0) {
    return { ok: true, message: translate("cleanupNone") };
  }

  await prisma.learningAsset.deleteMany({
    where: { id: { in: assets.map((asset) => asset.id) } },
  });
  const storage = await getStorage();
  for (const asset of assets) {
    await storage.delete(asset.storageKey).catch(() => undefined);
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.CLEANUP_LEARNING_ASSETS,
    "LearningPage",
    pageId,
    { count: assets.length, title: page.title },
  );

  return {
    ok: true,
    message: translate("cleanupDone", { count: assets.length }),
  };
}

export async function deleteLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("AdminLearning");
  if (!(await isLearningEnabled())) {
    return { error: translate("errors.learningDisabled") };
  }
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      title: true,
      _count: { select: { children: true } },
      assets: { select: { storageKey: true } },
    },
  });
  if (!page) return { error: translate("errors.notFound") };
  if (page._count.children > 0) {
    return { error: translate("errors.hasChildren") };
  }

  try {
    await prisma.learningPage.delete({ where: { id: pageId } });
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) {
      return { error: translate("errors.notFound") };
    }
    throw error;
  }
  const storage = await getStorage();
  for (const asset of page.assets) {
    await storage.delete(asset.storageKey).catch(() => undefined);
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.DELETE_LEARNING_PAGE,
    "LearningPage",
    pageId,
    { title: page.title },
  );
  redirect("/admin/learning");
}

export async function setLearningHomePageAction(
  formData: FormData,
): Promise<void> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  if (!(await isLearningEnabled())) return;
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { id: true, title: true, kind: true, status: true },
  });
  if (!page || page.kind !== "CONTENT" || page.status !== "PUBLISHED") return;

  try {
    await prisma.$transaction([
      prisma.learningPage.updateMany({ data: { isHome: false } }),
      prisma.learningPage.update({
        where: { id: pageId },
        data: { isHome: true, updatedById: user.id },
      }),
    ]);
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.SET_LEARNING_HOME,
    "LearningPage",
    pageId,
    { title: page.title },
  );
  revalidatePath("/admin/learning");
  revalidatePath("/learn");
}

export async function moveLearningPageAction(
  formData: FormData,
): Promise<void> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  if (!(await isLearningEnabled())) return;
  const pageId = String(formData.get("pageId") ?? "");
  const direction = String(formData.get("direction") ?? "");
  if (direction !== "up" && direction !== "down") return;

  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { id: true, title: true, parentId: true },
  });
  if (!page) return;

  const siblings = await prisma.learningPage.findMany({
    where: { parentId: page.parentId },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: { id: true },
  });
  const index = siblings.findIndex((sibling) => sibling.id === pageId);
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || targetIndex < 0 || targetIndex >= siblings.length) return;

  const reordered = [...siblings];
  [reordered[index], reordered[targetIndex]] = [
    reordered[targetIndex]!,
    reordered[index]!,
  ];
  try {
    await prisma.$transaction(
      reordered.map((sibling, position) =>
        prisma.learningPage.update({
          where: { id: sibling.id },
          data: { sortOrder: position * 10, updatedById: user.id },
        }),
      ),
    );
  } catch (error: unknown) {
    if (isPrismaNotFoundError(error)) return;
    throw error;
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.MOVE_LEARNING_PAGE,
    "LearningPage",
    pageId,
    { direction, title: page.title },
  );
  revalidatePath("/admin/learning");
  revalidatePath("/learn");
}

export async function recordLearningPageVisitAction(
  pageId: string,
): Promise<void> {
  if (!(await isLearningEnabled())) return;
  const context = await getLearningContext();
  if (!context?.activeStudentId) return;
  const parsedPageId = parseIdParam(
    typeof pageId === "string" ? pageId : undefined,
  );
  if (!parsedPageId) return;

  const menu = await getLearningMenu(context.activeStudentId);
  const page = flattenVisibleContent(menu).find(
    (node) => node.id === parsedPageId && node.slug,
  );
  if (!page) return;

  const cookieStore = await cookies();
  const next = withLearningLastPage(
    cookieStore.get(LEARNING_LAST_PAGE_COOKIE)?.value,
    context.activeStudentId,
    page.id,
  );
  cookieStore.set(LEARNING_LAST_PAGE_COOKIE, next, {
    httpOnly: true,
    sameSite: "lax",
    secure: learnerCookieSecure,
    path: "/learn",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function setLearningChildAction(
  formData: FormData,
): Promise<void> {
  if (!(await isLearningEnabled())) {
    redirect("/portal");
  }
  const session = await getLearnerSession();
  if (!session) redirect("/learn/login");

  const studentId = String(formData.get("studentId") ?? "");
  const students = await listAccessibleStudents(session.accountId);
  if (!students.some((student) => student.id === studentId)) {
    redirect("/learn");
  }

  const cookieStore = await cookies();
  cookieStore.set("learning_child", studentId, {
    httpOnly: true,
    sameSite: "lax",
    secure: learnerCookieSecure,
    path: "/learn",
    maxAge: 60 * 60 * 24 * 365,
  });

  const next = parseLearnerNext(formData.get("next"));
  redirect(next?.startsWith("/learn") ? next : "/learn");
}
