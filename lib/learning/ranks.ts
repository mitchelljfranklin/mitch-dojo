import type { LearnerRankSummary } from "@/lib/db/learning";

// Formats a learner's ranks as one label ("Karate · Blue belt · Jujitsu ·"),
// returning null when the learner has no enrolled disciplines.
export function formatLearnerRanks(
  ranks: readonly LearnerRankSummary[],
  labels: {
    entry: (discipline: string, belt: string) => string;
    entryNoBelt: (discipline: string) => string;
  },
): string | null {
  if (ranks.length === 0) return null;
  return ranks
    .map((rank) =>
      rank.beltName
        ? labels.entry(rank.disciplineName, rank.beltName)
        : labels.entryNoBelt(rank.disciplineName),
    )
    .join(" · ");
}
