import { z } from "zod";

import { ID_MAX_LENGTH } from "@/lib/schemas/limits";

export const learningPageRevisionSnapshotSchema = z.object({
  title: z.string().min(1).max(160),
  menuLabel: z.string().max(80).nullable(),
  slug: z
    .string()
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .nullable(),
  summary: z.string().max(300).nullable(),
  bodyMarkdown: z.string().max(200_000),
  videoId: z.string().max(64).nullable(),
  kind: z.enum(["CONTENT", "GROUP", "SCHEDULE"]),
  parentId: z.string().max(ID_MAX_LENGTH).nullable(),
  sortOrder: z.number().int().min(0).max(10_000),
  showInMenu: z.boolean(),
  rules: z
    .array(
      z.object({
        disciplineId: z.string().min(1).max(ID_MAX_LENGTH),
        minimumBeltId: z.string().max(ID_MAX_LENGTH).nullable(),
      }),
    )
    .max(50),
  studentIds: z.array(z.string().min(1).max(ID_MAX_LENGTH)).max(500),
});

export type LearningPageRevisionSnapshot = z.infer<
  typeof learningPageRevisionSnapshotSchema
>;

export function buildLearningPageRevisionSnapshot(page: {
  title: string;
  menuLabel: string | null;
  slug: string | null;
  summary: string | null;
  bodyMarkdown: string;
  videoId: string | null;
  kind: "CONTENT" | "GROUP" | "SCHEDULE";
  parentId: string | null;
  sortOrder: number;
  showInMenu: boolean;
  rules: { disciplineId: string; minimumBeltId: string | null }[];
  studentGrants: { studentId: string }[];
}): LearningPageRevisionSnapshot {
  return {
    title: page.title,
    menuLabel: page.menuLabel,
    slug: page.slug,
    summary: page.summary,
    bodyMarkdown: page.bodyMarkdown,
    videoId: page.videoId,
    kind: page.kind,
    parentId: page.parentId,
    sortOrder: page.sortOrder,
    showInMenu: page.showInMenu,
    rules: page.rules.map((rule) => ({
      disciplineId: rule.disciplineId,
      minimumBeltId: rule.minimumBeltId,
    })),
    studentIds: page.studentGrants.map((grant) => grant.studentId),
  };
}

export function parseLearningPageRevisionSnapshot(
  value: unknown,
): LearningPageRevisionSnapshot | null {
  const result = learningPageRevisionSnapshotSchema.safeParse(value);
  return result.success ? result.data : null;
}
