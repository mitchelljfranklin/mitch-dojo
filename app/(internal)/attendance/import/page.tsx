import { Breadcrumbs } from "@/components/breadcrumbs";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClipboardCheck } from "lucide-react";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";

import { AttendanceImportForm } from "./import-form";
import { otherImportLinks } from "@/lib/imports/links";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Attendance.import");
  return { title: translate("metaTitle") };
}

export default async function ImportAttendancePage() {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_MARK);
  const otherImports = otherImportLinks("attendance", user.permissions);
  const translate = await getTranslations("Attendance.import");
  const translateAttendance = await getTranslations("Attendance");

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateAttendance("title"), href: "/attendance" },
          { label: translate("breadcrumb") },
        ]}
      />
      <PageHeader icon={ClipboardCheck} title={translate("title")} />
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <SectionCard
          className="lg:col-span-2"
          title={translate("cardTitle")}
          description={translate("cardDescription")}
        >
          <div className="max-w-xl">
            <AttendanceImportForm otherImports={otherImports} />
          </div>
        </SectionCard>
        <SectionCard title={translate("columns")}>
          <div className="flex flex-col gap-4">
            <div className="bg-muted/30 overflow-x-auto rounded-lg border p-3 font-mono text-xs">
              Date,Course,Email,FirstName,LastName,Status
              <br />
              2026-01-15,Main Dojo Karate,jane@example.com,Jane,Doe,PRESENT
            </div>
            <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 ps-5 text-sm">
              <li>
                <code>Date</code> — {translate("dateLine")}
              </li>
              <li>
                <code>Course</code> — {translate("courseLine")}
              </li>
              <li>
                <code>Email</code> — {translate("studentLine")}
              </li>
              <li>
                <code>Status</code> — {translate("statusLine")}
              </li>
            </ul>
            <InfoCallout tone="neutral">{translate("note")}</InfoCallout>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
