export type OrganizationFormValues = {
  name: string;
  supportEmail: string;
  defaultCountry: string;
  defaultLocale: string;
  bookingHeadline: string;
  bookingDescription: string;
  learningEnabled: boolean;
};

export function isOrganizationFormDirty(
  saved: OrganizationFormValues,
  current: OrganizationFormValues,
): boolean {
  return (
    saved.name !== current.name ||
    saved.supportEmail !== current.supportEmail ||
    saved.defaultCountry !== current.defaultCountry ||
    saved.defaultLocale !== current.defaultLocale ||
    saved.bookingHeadline !== current.bookingHeadline ||
    saved.bookingDescription !== current.bookingDescription ||
    saved.learningEnabled !== current.learningEnabled
  );
}
