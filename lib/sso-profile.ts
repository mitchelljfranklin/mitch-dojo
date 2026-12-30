import type { SsoProviderKey } from "@/lib/db/sso";

export type SsoProfileClaims = {
  sub?: string;
  name?: string;
  email?: string;
  preferred_username?: string;
  email_verified?: boolean;
  // Entra ID's optional "email verified domain owner" claim. Entra does not
  // emit email_verified, so this is its tenant-verified email signal.
  xms_edov?: boolean;
};

export function mapSsoProfileClaims(
  profile: SsoProfileClaims,
  provider?: SsoProviderKey,
) {
  const emailVerified =
    typeof profile.email_verified === "boolean"
      ? profile.email_verified
      : provider === "entraId"
        ? profile.xms_edov === true
        : undefined;

  return {
    id: profile.sub ?? "",
    name: profile.name ?? profile.preferred_username ?? "",
    email: profile.email ?? "",
    emailVerified,
    roleId: "",
  };
}
