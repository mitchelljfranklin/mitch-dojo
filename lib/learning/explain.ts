import type {
  LearnerRank,
  LearningAccess,
  LearningAccessState,
  LearningRule,
} from "./access";

export type PreviewRuleAssessment = {
  disciplineId: string;
  disciplineName: string;
  minimumBeltId: string | null;
  minimumBeltName: string | null;
  enrolled: boolean;
  currentBeltName: string | null;
  meets: boolean;
};

export function assessRulesForRanks(
  rules: readonly LearningRule[],
  ranks: ReadonlyMap<string, LearnerRank>,
): PreviewRuleAssessment[] {
  return rules.map((rule) => {
    const rank = ranks.get(rule.disciplineId);
    const enrolled = Boolean(rank?.enrolled);
    const meets =
      enrolled &&
      (rule.minimumBeltId === null ||
        (rule.minimumOrder !== null &&
          rank?.currentOrder !== null &&
          rank?.currentOrder !== undefined &&
          rank.currentOrder >= rule.minimumOrder));
    return {
      disciplineId: rule.disciplineId,
      disciplineName: rule.disciplineName,
      minimumBeltId: rule.minimumBeltId,
      minimumBeltName: rule.minimumBeltName,
      enrolled,
      currentBeltName: rank?.currentBeltName ?? null,
      meets,
    };
  });
}

export type BlockingAncestor = {
  pageId: string;
  title: string;
  state: LearningAccessState;
};

export function findBlockingAncestor(
  pageId: string,
  pages: ReadonlyMap<
    string,
    { id: string; parentId: string | null; title: string }
  >,
  effective: ReadonlyMap<string, LearningAccess>,
): BlockingAncestor | null {
  const page = pages.get(pageId);
  if (!page) return null;
  const seen = new Set<string>([pageId]);
  let parentId = page.parentId;
  while (parentId) {
    if (seen.has(parentId)) return null;
    seen.add(parentId);
    const parent = pages.get(parentId);
    if (!parent) return null;
    const access = effective.get(parent.id);
    if (access && access.state !== "VISIBLE") {
      return {
        pageId: parent.id,
        title: parent.title,
        state: access.state,
      };
    }
    parentId = parent.parentId;
  }
  return null;
}
