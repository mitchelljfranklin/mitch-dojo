import { getSsoSettings } from "@/lib/settings";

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

  if (
    settings.entraIdEnabled &&
    settings.entraIdClientId &&
    settings.entraIdSecretConfigured
  ) {
    buttons.push({ id: "microsoft-entra-id", label: "Microsoft" });
  }
  if (
    settings.googleEnabled &&
    settings.googleClientId &&
    settings.googleSecretConfigured
  ) {
    buttons.push({ id: "google", label: "Google" });
  }
  if (
    settings.oidcEnabled &&
    settings.oidcIssuer &&
    settings.oidcClientId &&
    settings.oidcSecretConfigured
  ) {
    buttons.push({ id: "oidc", label: settings.oidcName || "SSO" });
  }

  return buttons;
}
