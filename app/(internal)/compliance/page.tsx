import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FileText, ShieldCheck, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Link as UiLink } from "@/components/ui/link";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { requirePermission } from "@/lib/auth";
import { listOutstandingAgreements } from "@/lib/db/agreements";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";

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

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="order-2 flex min-w-0 flex-col gap-4 lg:order-1 lg:col-span-2">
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
              <div className="divide-border/60 flex flex-col divide-y">
                {students.map((student) => (
                  <div
                    key={student.studentId}
                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <UiLink
                      href={`/students/${student.studentId}`}
                      className="font-medium"
                      dir="auto"
                    >
                      {student.lastName}, {student.firstName}
                    </UiLink>
                    <div className="flex flex-wrap gap-2">
                      {student.outstanding.map((document) => (
                        <Badge
                          key={document.documentId}
                          variant={
                            document.reSignRequired ? "secondary" : "outline"
                          }
                          className={cn(
                            "text-xs",
                            document.reSignRequired &&
                              "bg-warning/10 text-warning-text",
                          )}
                        >
                          {document.title}
                          {document.reSignRequired
                            ? translate("card.reSign")
                            : ""}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <aside className="order-1 flex flex-col gap-4 lg:order-2">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <StatCard
              label={translate("stats.students")}
              value={students.length}
              tone="accent"
              icon={<Users aria-hidden="true" className="size-4" />}
            />
            <StatCard
              label={translate("stats.signatures")}
              value={outstandingSignatures}
              tone="warning"
              icon={<FileText aria-hidden="true" className="size-4" />}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
