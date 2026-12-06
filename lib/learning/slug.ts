import { prisma } from "@/lib/prisma";

export function slugifyLearningTitle(title: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "page";
}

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
