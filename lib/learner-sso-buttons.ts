import { getSsoSettings } from "@/lib/settings";
import {
  isEntraIdConfigured,
  isGoogleConfigured,
  isOidcConfigured,
} from "@/lib/break-glass";

export type LearnerSsoButton = {
  id: string;
  label: string;
};

// Enabled providers as the learner sign-in surfaces should render them:
// mirrors buildSsoProviders() conditions so a half-configured provider never
// shows a button that would dead-end.
export async function getLearnerSsoButtons(): Promise<LearnerSsoButton[]> {
  const settings = await getSsoSettings();
  const buttons: LearnerSsoButton[] = [];

  if (isEntraIdConfigured(settings)) {
    buttons.push({ id: "microsoft-entra-id", label: "Microsoft" });
  }
  if (isGoogleConfigured(settings)) {
    buttons.push({ id: "google", label: "Google" });
  }
  if (isOidcConfigured(settings)) {
    buttons.push({ id: "oidc", label: settings.oidcName || "SSO" });
  }

  return buttons;
}
