export const LEARNING_MAX_TREE_DEPTH = 4;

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

export type NavigationNode = {
  id: string;
  kind: string;
  slug: string | null;
  title: string;
  summary: string | null;
  state: "VISIBLE" | "LOCKED";
  children: NavigationNode[];
};

// The first unlocked content page in visible menu-tree order — used by the
// learning home as the "Continue" shortcut (no per-page progress is tracked).
export function findFirstVisibleContent(
  nodes: readonly NavigationNode[],
): NavigationNode | null {
  return flattenVisibleContent(nodes)[0] ?? null;
}

// Every unlocked content page in visible menu-tree order.
export function flattenVisibleContent(
  nodes: readonly NavigationNode[],
): NavigationNode[] {
  const result: NavigationNode[] = [];
  for (const node of nodes) {
    if (node.state === "LOCKED") continue;
    if (node.kind === "CONTENT" && node.slug) result.push(node);
    result.push(...flattenVisibleContent(node.children));
  }
  return result;
}

export function findVisibleContentById(
  nodes: readonly NavigationNode[],
  pageId: string | null,
): NavigationNode | null {
  if (!pageId) return null;
  return (
    flattenVisibleContent(nodes).find((node) => node.id === pageId) ?? null
  );
}
