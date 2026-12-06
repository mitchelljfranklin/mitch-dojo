export type LearningPageOption = {
  id: string;
  title: string;
  parentId: string | null;
  kind: string;
  sortOrder: number;
};

export type OrderedLearningPageOption = LearningPageOption & {
  depth: number;
};

// Depth-first ordering so select dropdowns match the admin/learner tree.
export function orderLearningPageOptions(
  pages: readonly LearningPageOption[],
): OrderedLearningPageOption[] {
  const children = new Map<string | null, LearningPageOption[]>();
  for (const page of pages) {
    const siblings = children.get(page.parentId) ?? [];
    siblings.push(page);
    children.set(page.parentId, siblings);
  }
  for (const siblings of children.values()) {
    siblings.sort(
      (left, right) =>
        left.sortOrder - right.sortOrder ||
        left.title.localeCompare(right.title),
    );
  }

  const ordered: OrderedLearningPageOption[] = [];
  const visit = (parentId: string | null, depth: number): void => {
    for (const page of children.get(parentId) ?? []) {
      ordered.push({ ...page, depth });
      visit(page.id, depth + 1);
    }
  };
  visit(null, 0);

  // Defensive: a page whose parent is missing (possible only through direct
  // database edits) still appears rather than disappearing from the selector.
  const seen = new Set(ordered.map((page) => page.id));
  for (const page of pages) {
    if (!seen.has(page.id)) {
      ordered.push({ ...page, depth: 0 });
    }
  }
  return ordered;
}
