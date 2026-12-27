export const TRIAL_STAGES = [
  "NEW",
  "CONTACTED",
  "FIRST_CLASS",
  "CONVERTED",
  "LOST",
] as const;

export type TrialStage = (typeof TRIAL_STAGES)[number];

export function parseTrialStage(
  value: string | undefined,
): TrialStage | undefined {
  return TRIAL_STAGES.find((stage) => stage === value);
}

export const TRIAL_VIEWS = ["list", "board"] as const;

export type TrialView = (typeof TRIAL_VIEWS)[number];

// List stays the default so existing links, tests and dense scanning workflows
// are unchanged; the board is a URL-persisted alternate view (?view=board).
export function parseTrialView(value: string | undefined): TrialView {
  return TRIAL_VIEWS.find((view) => view === value) ?? "list";
}
