"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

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
} from "@/lib/db/learning";
import { isReservedLearningSlug } from "@/lib/learning/slug";
import { parseYouTubeVideoId } from "@/lib/learning/video";
import {
  learningPageCreateSchema,
  learningPageUpdateSchema,
  learningRulesInputSchema,
  learningStudentGrantInputSchema,
  type LearningRuleInput,
} from "@/lib/schemas/learning";

export type LearningActionState =
  { ok: true; message: string } | { error: string } | undefined;

const MAX_TREE_DEPTH = 3;

async function validateParent(
  pageId: string | null,
  parentId: string | null,
): Promise<"cycle" | "depth" | "scheduleParent" | null> {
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

  let depth = 1;
  while (current) {
    if (current.kind === "SCHEDULE") return "scheduleParent";
    if (!current.parentId) break;
    if (pageId && current.parentId === pageId) return "cycle";

    const nextParentId = current.parentId;
    current = await prisma.learningPage.findUnique({
      where: { id: nextParentId },
      select: { id: true, parentId: true, kind: true },
    });
    if (!current) return "cycle";

    depth += 1;
    if (depth > MAX_TREE_DEPTH) return "depth";
  }

  return depth > MAX_TREE_DEPTH - 1 ? "depth" : null;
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

  if (parsed.data.kind === "SCHEDULE") {
    const existing = await prisma.learningPage.findFirst({
      where: { kind: "SCHEDULE" },
      select: { id: true },
    });
    if (existing) {
      return { error: translate("errors.scheduleExists") };
    }
  }

  const slug =
    parsed.data.kind === "CONTENT"
      ? await uniqueLearningSlug(parsed.data.title)
      : null;
  const siblingMax = await prisma.learningPage.aggregate({
    where: { parentId: parsed.data.parentId },
    _max: { sortOrder: true },
  });
  const page = await prisma.learningPage.create({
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

  if (parsed.data.kind === "SCHEDULE") {
    if (page._count.children > 0) {
      return { error: translate("errors.hasChildren") };
    }
    const existingSchedule = await prisma.learningPage.findFirst({
      where: { kind: "SCHEDULE", id: { not: pageId } },
      select: { id: true },
    });
    if (existingSchedule) {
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
  });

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

export async function publishLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("AdminLearning");
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: {
      id: true,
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

  await prisma.learningPage.update({
    where: { id: pageId },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      updatedById: user.id,
    },
  });
  await logAudit(
    user.id,
    AUDIT_ACTIONS.PUBLISH_LEARNING_PAGE,
    "LearningPage",
    pageId,
  );
  return { ok: true, message: translate("published") };
}

export async function unpublishLearningPageAction(
  _previousState: LearningActionState,
  formData: FormData,
): Promise<LearningActionState> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const translate = await getTranslations("AdminLearning");
  const pageId = String(formData.get("pageId") ?? "");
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
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const pageId = String(formData.get("pageId") ?? "");

  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { status: true, bodyMarkdown: true },
  });
  if (!page) return { error: translate("errors.notFound") };
  if (page.status === "PUBLISHED" && !canManage) {
    return { error: translate("errors.publishedLocked") };
  }

  const currentBody = formData.get("bodyMarkdown");
  if (typeof currentBody !== "string") {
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
    { count: assets.length },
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
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: {
      id: true,
      _count: { select: { children: true } },
      assets: { select: { storageKey: true } },
    },
  });
  if (!page) return { error: translate("errors.notFound") };
  if (page._count.children > 0) {
    return { error: translate("errors.hasChildren") };
  }

  await prisma.learningPage.delete({ where: { id: pageId } });
  const storage = await getStorage();
  for (const asset of page.assets) {
    await storage.delete(asset.storageKey).catch(() => undefined);
  }
  await logAudit(
    user.id,
    AUDIT_ACTIONS.DELETE_LEARNING_PAGE,
    "LearningPage",
    pageId,
  );
  redirect("/admin/learning");
}

export async function setLearningHomePageAction(
  formData: FormData,
): Promise<void> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const pageId = String(formData.get("pageId") ?? "");
  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { id: true, kind: true, status: true },
  });
  if (!page || page.kind !== "CONTENT" || page.status !== "PUBLISHED") return;

  await prisma.$transaction([
    prisma.learningPage.updateMany({ data: { isHome: false } }),
    prisma.learningPage.update({
      where: { id: pageId },
      data: { isHome: true, updatedById: user.id },
    }),
  ]);
  await logAudit(
    user.id,
    AUDIT_ACTIONS.SET_LEARNING_HOME,
    "LearningPage",
    pageId,
  );
  revalidatePath("/admin/learning");
  revalidatePath("/learn");
}

export async function moveLearningPageAction(
  formData: FormData,
): Promise<void> {
  const user = await requirePermission(PERMISSIONS.LEARNING_MANAGE);
  const pageId = String(formData.get("pageId") ?? "");
  const direction = String(formData.get("direction") ?? "");
  if (direction !== "up" && direction !== "down") return;

  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { id: true, parentId: true },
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
  await prisma.$transaction(
    reordered.map((sibling, position) =>
      prisma.learningPage.update({
        where: { id: sibling.id },
        data: { sortOrder: position * 10, updatedById: user.id },
      }),
    ),
  );
  await logAudit(
    user.id,
    AUDIT_ACTIONS.MOVE_LEARNING_PAGE,
    "LearningPage",
    pageId,
    { direction },
  );
  revalidatePath("/admin/learning");
  revalidatePath("/learn");
}

export async function setLearningChildAction(
  formData: FormData,
): Promise<void> {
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

  const next = String(formData.get("next") ?? "/learn");
  redirect(next.startsWith("/learn") ? next : "/learn");
}
