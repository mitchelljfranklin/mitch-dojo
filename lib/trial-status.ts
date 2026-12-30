export type StudentStatusValue = "TRIAL" | "ACTIVE" | "INACTIVE" | "ALUMNI";

export type TrialStageValue =
  "NEW" | "CONTACTED" | "FIRST_CLASS" | "CONVERTED" | "LOST";

export const OPEN_TRIAL_STAGES: readonly TrialStageValue[] = [
  "NEW",
  "CONTACTED",
  "FIRST_CLASS",
];

export type TrialStagePatch = {
  trialStage?: TrialStageValue | null;
  convertedAt?: Date | null;
};

function isOpenTrialStage(
  stage: TrialStageValue | null,
): stage is "NEW" | "CONTACTED" | "FIRST_CLASS" {
  return stage !== null && OPEN_TRIAL_STAGES.includes(stage);
}

// Keeps a manual student status change in step with the trial pipeline:
// TRIAL students always have an open stage, ACTIVE students with trial history
// are converted, and INACTIVE/ALUMNI students leave the open pipeline as LOST.
// Active non-trial members (trialStage null) stay out of the pipeline.
export function reconcileTrialStageForStatus(input: {
  status: StudentStatusValue;
  trialStage: TrialStageValue | null;
  convertedAt: Date | null;
  now?: Date;
}): TrialStagePatch {
  if (input.status === "TRIAL") {
    if (isOpenTrialStage(input.trialStage)) {
      return input.convertedAt === null ? {} : { convertedAt: null };
    }
    return { trialStage: "NEW", convertedAt: null };
  }

  if (input.status === "ACTIVE") {
    if (input.trialStage === null) return {};
    if (input.trialStage === "CONVERTED") {
      return input.convertedAt === null
        ? { convertedAt: input.now ?? new Date() }
        : {};
    }
    return {
      trialStage: "CONVERTED",
      convertedAt: input.convertedAt ?? input.now ?? new Date(),
    };
  }

  if (isOpenTrialStage(input.trialStage)) {
    return { trialStage: "LOST" };
  }
  return {};
}
