import { z } from "zod";

export const learningPageKindSchema = z.enum(["CONTENT", "GROUP", "SCHEDULE"]);

export const learningPageCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  kind: learningPageKindSchema.default("CONTENT"),
  parentId: z
    .preprocess((value) => value ?? "", z.string())
    .transform((value) => (value.length > 0 ? value : null)),
});

// Disabled inputs (e.g. the slug on a group/schedule page) are absent from
// FormData, so optional fields must treat null as an empty string rather than
// failing validation.
const formText = (max: number) =>
  z
    .preprocess(
      (value) => (value === null || value === undefined ? "" : value),
      z.string().trim().max(max),
    )
    .transform((value) => (value.length > 0 ? value : null));

export const learningPageUpdateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  menuLabel: formText(80),
  slug: z
    .preprocess(
      (value) => (value === null || value === undefined ? "" : value),
      z.string().trim().toLowerCase().max(120),
    )
    .refine(
      (value) => value.length === 0 || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
      "Use lowercase letters, numbers and hyphens",
    ),
  summary: formText(300),
  bodyMarkdown: z
    .preprocess(
      (value) => (value === null || value === undefined ? "" : value),
      z.string().max(200_000),
    )
    .default(""),
  videoUrl: z
    .preprocess(
      (value) => (value === null || value === undefined ? "" : value),
      z.string().trim().max(300),
    )
    .default(""),
  kind: learningPageKindSchema,
  parentId: z
    .preprocess((value) => value ?? "", z.string())
    .transform((value) => (value.length > 0 ? value : null)),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  showInMenu: z.boolean().default(true),
  rules: z
    .preprocess(
      (value) => (value === null || value === undefined ? "[]" : value),
      z.string(),
    )
    .default("[]"),
  studentIds: z
    .preprocess(
      (value) => (value === null || value === undefined ? "[]" : value),
      z.string(),
    )
    .default("[]"),
});

export const learningStudentGrantInputSchema = z
  .array(z.string().min(1))
  .max(500)
  .default([]);

export const learningRuleInputSchema = z.object({
  disciplineId: z.string().min(1),
  minimumBeltId: z
    .string()
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export const learningRulesInputSchema = z
  .array(learningRuleInputSchema)
  .max(20)
  .default([]);

export type LearningPageKindInput = z.infer<typeof learningPageKindSchema>;
export type LearningRuleInput = z.infer<typeof learningRuleInputSchema>;
