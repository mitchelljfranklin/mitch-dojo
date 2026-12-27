import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { FileText } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getEmailTemplateSettings } from "@/lib/settings";

import { EmailTemplatesForm } from "../email-templates-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.templates");
  return { title: translate("metaTitle") };
}

export default async function AdminTemplatesPage() {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.templates");
  const emailTemplates = await getEmailTemplateSettings();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={FileText}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <SettingsSection
        icon={FileText}
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <EmailTemplatesForm
          templates={{
            classReminderSubject: emailTemplates.classReminderSubject,
            classReminderBody: emailTemplates.classReminderBody,
            paymentReminderSubject: emailTemplates.paymentReminderSubject,
            paymentReminderBody: emailTemplates.paymentReminderBody,
            birthdaySubject: emailTemplates.birthdaySubject,
            birthdayBody: emailTemplates.birthdayBody,
            bookingSubject: emailTemplates.bookingSubject,
            bookingBody: emailTemplates.bookingBody,
            bookingStaffSubject: emailTemplates.bookingStaffSubject,
            bookingStaffBody: emailTemplates.bookingStaffBody,
            gradingInviteSubject: emailTemplates.gradingInviteSubject,
            gradingInviteBody: emailTemplates.gradingInviteBody,
            trialFollowUpSubject: emailTemplates.trialFollowUpSubject,
            trialFollowUpBody: emailTemplates.trialFollowUpBody,
            agreementReminderSubject: emailTemplates.agreementReminderSubject,
            agreementReminderBody: emailTemplates.agreementReminderBody,
            verificationReminderSubject:
              emailTemplates.verificationReminderSubject,
            verificationReminderBody: emailTemplates.verificationReminderBody,
          }}
        />
      </SettingsSection>
    </div>
  );
}
