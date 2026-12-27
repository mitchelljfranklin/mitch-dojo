import { Breadcrumbs } from "@/components/breadcrumbs";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { StudentForm } from "@/components/student-form";
import { createStudentAction } from "@/lib/actions/students";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { listAssignableLocations } from "@/lib/db/locations";
import { listHouseholdOptions } from "@/lib/db/households";
import { prisma } from "@/lib/prisma";
import { getOrganizationSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Students");
  return { title: translate("actions.new") };
}

export default async function NewStudentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_CREATE);
  const translate = await getTranslations("Students");
  const query = await searchParams;
  const defaultStatus =
    query.status === "ACTIVE" ||
    query.status === "TRIAL" ||
    query.status === "INACTIVE" ||
    query.status === "ALUMNI"
      ? query.status
      : undefined;
  const [locations, disciplines, households, organization] = await Promise.all([
    listAssignableLocations(),
    prisma.discipline.findMany({
      where: { isActive: true },
      select: { id: true, name: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    listHouseholdOptions(),
    getOrganizationSettings(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translate("title"), href: "/students" },
          { label: translate("actions.new") },
        ]}
      />
      <PageHeader
        icon={Users}
        title={translate("actions.new")}
        description={translate("form.createDescription")}
      />
      <SectionCard title={translate("form.detailsTitle")}>
        <div className="max-w-3xl">
          <StudentForm
            action={createStudentAction}
            locations={locations}
            disciplines={disciplines}
            households={households}
            defaultCountry={organization.defaultCountry}
            submitLabel={translate("form.create")}
            canViewMedical={hasPermission(
              user.permissions,
              PERMISSIONS.STUDENTS_MEDICAL,
            )}
            defaultStatus={defaultStatus}
          />
        </div>
      </SectionCard>
    </div>
  );
}
