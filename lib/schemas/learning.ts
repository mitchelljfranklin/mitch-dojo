import { z } from "zod";

export const learningPageKindSchema = z.enum(["CONTENT", "GROUP", "SCHEDULE"]);

export const learningPageCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  kind: learningPageKindSchema.default("CONTENT"),
  parentId: z
    .string()
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null)),
});

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

export const learningPageUpdateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  menuLabel: optionalText(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .optional()
    .default("")
    .refine(
      (value) => value.length === 0 || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
      "Use lowercase letters, numbers and hyphens",
    ),
  summary: optionalText(300),
  bodyMarkdown: z.string().max(200_000).default(""),
  kind: learningPageKindSchema,
  parentId: z
    .string()
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null)),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  showInMenu: z.boolean().default(true),
  rules: z.string().optional().default("[]"),
});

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
