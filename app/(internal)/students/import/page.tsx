import { Breadcrumbs } from "@/components/breadcrumbs";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { StudentImportForm } from "./import-form";
import { otherImportLinks } from "@/lib/imports/links";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listLocations } from "@/lib/db/locations";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Students.import");
  return { title: translate("metaTitle") };
}

export default async function ImportStudentsPage() {
  const user = await requirePermission(PERMISSIONS.STUDENTS_CREATE);
  const otherImports = otherImportLinks("students", user.permissions);
  const translate = await getTranslations("Students.import");
  const translateStudents = await getTranslations("Students");
  const locations = await listLocations();
  const locationNames = locations.map((location) => location.name);

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateStudents("title"), href: "/students" },
          { label: translate("title") },
        ]}
      />
      <PageHeader icon={Users} title={translate("title")} />
      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard
          className="lg:col-span-2"
          title={translate("cardTitle")}
          description={translate("cardDescription")}
        >
          <div className="max-w-2xl">
            <StudentImportForm otherImports={otherImports} />
          </div>
        </SectionCard>

        <SectionCard title={translate("columns")}>
          <div className="flex flex-col gap-4 text-sm">
            <ul className="text-muted-foreground list-disc space-y-1 ps-5 text-xs">
              <li>
                <code>FirstName</code>, <code>LastName</code> —{" "}
                {translate("required")}
              </li>
              <li>
                <code>Email</code>, <code>Phone</code>, <code>DateOfBirth</code>{" "}
                (YYYY-MM-DD)
              </li>
              <li>
                <code>GuardianName</code>, <code>GuardianEmail</code>,{" "}
                <code>GuardianPhone</code>
              </li>
              <li>
                <code>EmergencyContactName</code>,{" "}
                <code>EmergencyContactPhone</code>
              </li>
              <li>
                <code>Status</code> — {translate("statusLine")}
              </li>
              <li>
                <code>Locations</code> — {translate("locationsLine")}{" "}
                <code>Main Dojo;Northside Dojo</code>
              </li>
              <li>
                <code>PrimaryLocation</code> — {translate("primaryLine")}
              </li>
              <li>
                <code>Notes</code>
              </li>
            </ul>
            <p className="text-muted-foreground text-xs">
              {translate("available")}{" "}
              {locationNames.length > 0
                ? locationNames.join(", ")
                : translate("noneYet")}
            </p>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
