export type ListView = "rows" | "cards";

export const VENDOR_VIEW_COOKIE = "vendors_view";
export const STUDENTS_VIEW_COOKIE = "students_view";
export const CLASSES_VIEW_COOKIE = "classes_view";

export const LIST_VIEW_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

export function parseListView(value: string | undefined | null): ListView {
  return value === "rows" ? "rows" : "cards";
}

export function parseStudentListView(
  value: string | undefined | null,
): ListView {
  return value === "cards" ? "cards" : "rows";
}

export function parseClassesListView(
  value: string | undefined | null,
): ListView {
  return value === "rows" ? "rows" : "cards";
}
