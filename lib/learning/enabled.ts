import { redirect } from "next/navigation";

import { isLearningEnabled } from "@/lib/settings";

export const LEARNING_DISABLED_REDIRECT = "/portal";

// Content pages enforce the switch themselves instead of relying solely on the
// shared layout check, so parallel rendering or client navigation can never
// query streaming learner content while curriculum is disabled.
export async function requireLearningContentEnabled(): Promise<void> {
  if (!(await isLearningEnabled())) {
    redirect(LEARNING_DISABLED_REDIRECT);
  }
}
