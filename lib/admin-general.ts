export type OrganizationFormValues = {
  name: string;
  supportEmail: string;
  defaultCountry: string;
  defaultLocale: string;
};

export function isOrganizationFormDirty(
  saved: OrganizationFormValues,
  current: OrganizationFormValues,
): boolean {
  return (
    saved.name !== current.name ||
    saved.supportEmail !== current.supportEmail ||
    saved.defaultCountry !== current.defaultCountry ||
    saved.defaultLocale !== current.defaultLocale
  );
}
