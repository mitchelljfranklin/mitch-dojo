export const LEARNING_LAST_PAGE_COOKIE = "learning_last_page";

const MAX_STORED_STUDENTS = 20;

export function parseLearningLastPages(
  raw: string | undefined,
): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, string> = {};
    for (const [studentId, pageId] of Object.entries(parsed)) {
      if (
        typeof pageId === "string" &&
        pageId.length > 0 &&
        pageId.length <= 64 &&
        studentId.length > 0 &&
        studentId.length <= 64
      ) {
        result[studentId] = pageId;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function getLearningLastPage(
  raw: string | undefined,
  studentId: string,
): string | null {
  return parseLearningLastPages(raw)[studentId] ?? null;
}

export function withLearningLastPage(
  raw: string | undefined,
  studentId: string,
  pageId: string,
): string {
  const pages = parseLearningLastPages(raw);
  delete pages[studentId];
  pages[studentId] = pageId;
  const trimmed = Object.fromEntries(
    Object.entries(pages).slice(-MAX_STORED_STUDENTS),
  );
  return JSON.stringify(trimmed);
}
