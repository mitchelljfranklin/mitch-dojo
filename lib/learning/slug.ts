// Route segments under /learn that a content slug must never shadow. A content
// page with slug "schedule" or "account" would be unreachable behind the
// system route at the same path.
export const RESERVED_LEARNING_SLUGS: readonly string[] = [
  "login",
  "account",
  "invite",
  "auth",
  "schedule",
  "search",
];

export function isReservedLearningSlug(slug: string): boolean {
  return RESERVED_LEARNING_SLUGS.includes(slug);
}

export function slugifyLearningTitle(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
  if (!base) return "page";
  return isReservedLearningSlug(base) ? `${base}-page` : base;
}
