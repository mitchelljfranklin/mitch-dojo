export const SSO_CALLBACK_PROVIDER_IDS = {
  entra: "microsoft-entra-id",
  google: "google",
  oidc: "oidc",
} as const;

export type SsoCallbackProvider = keyof typeof SSO_CALLBACK_PROVIDER_IDS;

export type SsoCallbackUrls = Record<
  SsoCallbackProvider,
  { staff: string; learner: string }
>;

const STAFF_CALLBACK_BASE_PATH = "/api/auth/callback";
const LEARNER_CALLBACK_BASE_PATH = "/api/learner-auth/callback";

export function buildSsoCallbackUrls(appUrl: string): SsoCallbackUrls {
  const baseUrl = appUrl.replace(/\/+$/, "");

  function forProvider(provider: SsoCallbackProvider) {
    const providerId = SSO_CALLBACK_PROVIDER_IDS[provider];
    return {
      staff: `${baseUrl}${STAFF_CALLBACK_BASE_PATH}/${providerId}`,
      learner: `${baseUrl}${LEARNER_CALLBACK_BASE_PATH}/${providerId}`,
    };
  }

  return {
    entra: forProvider("entra"),
    google: forProvider("google"),
    oidc: forProvider("oidc"),
  };
}
