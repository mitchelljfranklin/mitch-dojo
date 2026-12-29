import { PERMISSIONS, type Permission } from "@/lib/permissions";

export type SetupChecklistId =
  | "school"
  | "booking"
  | "agreements"
  | "smtp"
  | "verifications"
  | "learningHome";

export type SetupChecklistItem = {
  id: SetupChecklistId;
  done: boolean;
  href: string;
  permission: Permission;
};

export type SetupChecklistInput = {
  organizationName: string;
  supportEmail: string;
  bookingHeadline: string;
  bookingDescription: string;
  enabledAgreementCount: number;
  smtpConfigured: boolean;
  activeVerificationTypeCount: number;
  learningHomePublished: boolean;
  learningEnabled?: boolean;
};

export function buildSetupChecklist(
  input: SetupChecklistInput,
): SetupChecklistItem[] {
  return [
    {
      id: "school",
      done:
        input.organizationName.trim().length > 0 &&
        input.supportEmail.trim().length > 0,
      href: "/admin/general",
      permission: PERMISSIONS.SETTINGS_MANAGE,
    },
    {
      id: "booking",
      done:
        input.bookingHeadline.trim().length > 0 &&
        input.bookingDescription.trim().length > 0,
      href: "/admin/appearance",
      permission: PERMISSIONS.SETTINGS_MANAGE,
    },
    {
      id: "agreements",
      done: input.enabledAgreementCount > 0,
      href: "/admin/documents",
      permission: PERMISSIONS.SETTINGS_MANAGE,
    },
    {
      id: "smtp",
      done: input.smtpConfigured,
      href: "/admin/email",
      permission: PERMISSIONS.SETTINGS_MANAGE,
    },
    {
      id: "verifications",
      done: input.activeVerificationTypeCount > 0,
      href: "/admin/verifications",
      permission: PERMISSIONS.SETTINGS_MANAGE,
    },
    ...(input.learningEnabled === false
      ? []
      : [
          {
            id: "learningHome" as const,
            done: input.learningHomePublished,
            href: "/admin/learning",
            permission: PERMISSIONS.LEARNING_VIEW,
          },
        ]),
  ];
}
