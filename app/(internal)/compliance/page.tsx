import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { requirePermission } from "@/lib/auth";
import { listOutstandingAgreements } from "@/lib/db/agreements";
import { PERMISSIONS } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Compliance");
  return { title: translate("metaTitle") };
}

export default async function CompliancePage() {
  await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const translate = await getTranslations("Compliance");
  const students = await listOutstandingAgreements();

  const outstandingSignatures = students.reduce(
    (total, student) => total + student.outstanding.length,
    0,
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={ShieldCheck}
        title={translate("title")}
        description={translate("subtitle")}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label={translate("stats.students")}
          value={students.length}
          tone="accent"
        />
        <StatCard
          label={translate("stats.signatures")}
          value={outstandingSignatures}
          tone="warning"
        />
      </div>

      <SectionCard
        title={translate("card.title")}
        description={translate("card.description")}
      >
        {students.length === 0 ? (
          <EmptyState
            icon="compliance"
            title={translate("card.empty")}
            description=""
            compact
          />
        ) : (
          <div className="flex flex-col divide-y">
            {students.map((student) => (
              <div
                key={student.studentId}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <Link
                  href={`/students/${student.studentId}`}
                  className="font-medium hover:underline"
                >
                  {student.lastName}, {student.firstName}
                </Link>
                <div className="flex flex-wrap gap-2">
                  {student.outstanding.map((document) => (
                    <Badge
                      key={document.documentId}
                      variant={
                        document.reSignRequired ? "secondary" : "outline"
                      }
                    >
                      {document.title}
                      {document.reSignRequired ? translate("card.reSign") : ""}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
