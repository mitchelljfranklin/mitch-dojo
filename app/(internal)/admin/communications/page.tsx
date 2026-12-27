import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { FileText, Mail } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getCommunicationsSettings } from "@/lib/settings";

import { CommunicationsForm } from "../communications-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.communications");
  return { title: translate("metaTitle") };
}

export default async function AdminCommunicationsPage() {
  await requirePermission(PERMISSIONS.COMMUNICATIONS_EDIT);
  const translate = await getTranslations("Admin.communications");
  const communicationsSettings = await getCommunicationsSettings();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={Mail}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <Button asChild variant="outline" size="sm">
            <UiLink href="/admin/templates">
              <FileText aria-hidden="true" className="size-4" />
              {translate("templatesLink")}
            </UiLink>
          </Button>
        }
      />

      <CommunicationsForm
        classRemindersEnabled={communicationsSettings.classRemindersEnabled}
        classReminderHoursBefore={
          communicationsSettings.classReminderHoursBefore
        }
        paymentRemindersEnabled={communicationsSettings.paymentRemindersEnabled}
        paymentReminderDaysBeforeDue={
          communicationsSettings.paymentReminderDaysBeforeDue
        }
        paymentReminderOverdueDays={
          communicationsSettings.paymentReminderOverdueDays
        }
        birthdayEmailsEnabled={communicationsSettings.birthdayEmailsEnabled}
        trialFollowUpsEnabled={communicationsSettings.trialFollowUpsEnabled}
        trialFollowUpDaysAfterJoin={
          communicationsSettings.trialFollowUpDaysAfterJoin
        }
        bookingConfirmationsEnabled={
          communicationsSettings.bookingConfirmationsEnabled
        }
        bookingStaffAlertsEnabled={
          communicationsSettings.bookingStaffAlertsEnabled
        }
        bookingStaffAlertRecipients={
          communicationsSettings.bookingStaffAlertRecipients
        }
        agreementRemindersEnabled={
          communicationsSettings.agreementRemindersEnabled
        }
        verificationRemindersEnabled={
          communicationsSettings.verificationRemindersEnabled
        }
        verificationReminderDaysBefore={
          communicationsSettings.verificationReminderDaysBefore
        }
        verificationReminderRecipients={
          communicationsSettings.verificationReminderRecipients
        }
      />
    </div>
  );
}
