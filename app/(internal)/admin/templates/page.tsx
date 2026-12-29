import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { FileText } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import {
  getEmailTemplateSettings,
  getOrganizationSettings,
} from "@/lib/settings";

import { EmailTemplatesForm } from "../email-templates-form";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.templates");
  return { title: translate("metaTitle") };
}

type AdminTemplatesPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function AdminTemplatesPage({
  searchParams,
}: AdminTemplatesPageProps) {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.templates");
  const query = normalizeSearchParams(await searchParams);
  const [emailTemplates, organization] = await Promise.all([
    getEmailTemplateSettings(),
    getOrganizationSettings(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={FileText}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <EmailTemplatesForm
        initialTemplate={query.template}
        organizationName={organization.name}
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
    </div>
  );
}
