// Pure learning-access evaluation. The database layer supplies the learner's
// current rank per discipline and the page rules; keeping the decision logic
// pure makes the menu, page route, preview and tests agree.

export type LearningAccessState = "VISIBLE" | "LOCKED" | "HIDDEN";

export type LearningRule = {
  disciplineId: string;
  disciplineName: string;
  minimumBeltId: string | null;
  minimumBeltName: string | null;
  minimumOrder: number | null;
};

export type LearnerRank = {
  disciplineId: string;
  enrolled: boolean;
  currentOrder: number | null;
  currentBeltName: string | null;
};

export type RequiredRank = {
  disciplineName: string;
  beltName: string;
};

export type LearningAccess = {
  state: LearningAccessState;
  required: RequiredRank | null;
};

export const VISIBLE: LearningAccess = { state: "VISIBLE", required: null };
export const HIDDEN: LearningAccess = { state: "HIDDEN", required: null };

// A page with no rules is open to every signed-in learner. Rules are any-of:
// one passing discipline/rank pair is enough. If the learner trains a listed
// discipline but does not meet any rule, the page is locked with the nearest
// required rank. If they train none of the listed disciplines, it is hidden.
export function evaluateLearningRules(
  rules: readonly LearningRule[],
  ranks: ReadonlyMap<string, LearnerRank>,
): LearningAccess {
  if (rules.length === 0) return VISIBLE;

  let applicable = false;
  let bestGap = Number.POSITIVE_INFINITY;
  let bestRequired: RequiredRank | null = null;

  for (const rule of rules) {
    const rank = ranks.get(rule.disciplineId);
    if (!rank?.enrolled) continue;
    applicable = true;

    const meetsRank =
      rule.minimumBeltId === null ||
      (rule.minimumOrder !== null &&
        rank.currentOrder !== null &&
        rank.currentOrder >= rule.minimumOrder);
    if (meetsRank) return VISIBLE;

    // No belt yet counts as below every minimum, so the pending rank is still
    // reported to the learner instead of a generic message.
    const currentOrder = rank.currentOrder ?? -1;
    const gap =
      rule.minimumOrder === null
        ? Number.POSITIVE_INFINITY
        : rule.minimumOrder - currentOrder;
    if (gap < bestGap) {
      bestGap = gap;
      bestRequired = {
        disciplineName: rule.disciplineName,
        beltName: rule.minimumBeltName ?? rule.disciplineName,
      };
    }
  }

  if (!applicable) return HIDDEN;
  return {
    state: "LOCKED",
    required: bestRequired ?? {
      disciplineName: "your discipline",
      beltName: "the required rank",
    },
  };
}

export function combineAccess(
  states: readonly LearningAccess[],
): LearningAccess {
  if (states.some((state) => state.state === "HIDDEN")) return HIDDEN;
  const locked = states.find((state) => state.state === "LOCKED");
  return locked ?? VISIBLE;
}

export type AccessTreePage = {
  id: string;
  parentId: string | null;
  status: "DRAFT" | "PUBLISHED";
};

// A page is only as accessible as its ancestors: a hidden ancestor hides the
// subtree, and a locked ancestor locks it.
export function resolveEffectiveAccess(
  pageId: string,
  pages: ReadonlyMap<string, AccessTreePage>,
  ownAccess: ReadonlyMap<string, LearningAccess>,
): LearningAccess {
  const chain: LearningAccess[] = [];
  let current = pages.get(pageId);
  const seen = new Set<string>();

  while (current) {
    if (seen.has(current.id)) return HIDDEN;
    seen.add(current.id);

    const access =
      current.status === "PUBLISHED"
        ? (ownAccess.get(current.id) ?? HIDDEN)
        : HIDDEN;
    chain.push(access);
    if (!current.parentId) break;

    const parent = pages.get(current.parentId);
    if (!parent) return HIDDEN;
    current = parent;
  }

  return combineAccess(chain);
}
