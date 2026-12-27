import type { TrainerVerificationFilter } from "@/lib/schemas/trainer";

export type TrainerVerificationCounts = {
  expired: number;
  expiring: number;
  missing: number;
};

export type ReadinessTrainer = {
  isActive: boolean;
  verifications: TrainerVerificationCounts;
};

// Readiness/attention only considers active trainers. Inactive trainers keep
// their cards and credential chips, but never inflate the banner totals or the
// "needs attention" filter. Optional credentials are excluded upstream in
// getVerificationSummaries so expiring optional records stay visible without
// marking a trainer as needing attention.
export function trainerNeedsVerificationAttention(
  trainer: ReadinessTrainer,
): boolean {
  if (!trainer.isActive) return false;
  const { expired, expiring, missing } = trainer.verifications;
  return expired + expiring + missing > 0;
}

export function summarizeVerificationReadiness(
  trainers: readonly ReadinessTrainer[],
): TrainerVerificationCounts & { attention: number } {
  let expired = 0;
  let expiring = 0;
  let missing = 0;
  let attention = 0;
  for (const trainer of trainers) {
    if (!trainer.isActive) continue;
    expired += trainer.verifications.expired;
    expiring += trainer.verifications.expiring;
    missing += trainer.verifications.missing;
    if (trainerNeedsVerificationAttention(trainer)) attention += 1;
  }
  return { expired, expiring, missing, attention };
}

export function matchesTrainerVerificationFilter(
  trainer: ReadinessTrainer,
  filter: TrainerVerificationFilter,
): boolean {
  const { expired, expiring, missing } = trainer.verifications;
  switch (filter) {
    case "all":
      return true;
    case "attention":
      return trainerNeedsVerificationAttention(trainer);
    case "expired":
      return expired > 0;
    case "expiring":
      return expiring > 0;
    case "missing":
      return missing > 0;
    case "valid":
      return expired + expiring + missing === 0;
    default:
      return true;
  }
}
