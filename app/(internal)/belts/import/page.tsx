import { Breadcrumbs } from "@/components/breadcrumbs";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Award } from "lucide-react";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listDisciplines } from "@/lib/db/belts";

import { BeltImportForm } from "./import-form";
import { otherImportLinks } from "@/lib/imports/links";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts.import");
  return { title: translate("metaTitle") };
}

export default async function ImportBeltHistoryPage() {
  const user = await requirePermission(PERMISSIONS.BELTS_EDIT);
  const otherImports = otherImportLinks("belts", user.permissions);
  const translate = await getTranslations("Belts.import");
  const translateBelts = await getTranslations("Belts");
  const disciplines = await listDisciplines();
  const activeDisciplines = disciplines.filter(
    (discipline) => discipline.isActive,
  );

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateBelts("title"), href: "/belts" },
          { label: translate("breadcrumb") },
        ]}
      />
      <PageHeader icon={Award} title={translate("title")} />
      <div className="grid gap-4 lg:grid-cols-3 lg:items-start">
        <SectionCard
          className="lg:col-span-2"
          title={translate("cardTitle")}
          description={translate("cardDescription")}
        >
          {activeDisciplines.length === 0 ? (
            <InfoCallout tone="warning">
              {translate("noDisciplines")}
            </InfoCallout>
          ) : (
            <div className="max-w-xl">
              <BeltImportForm
                otherImports={otherImports}
                disciplines={activeDisciplines.map((discipline) => ({
                  id: discipline.id,
                  name: discipline.name,
                }))}
              />
            </div>
          )}
        </SectionCard>
        <SectionCard title={translate("columns")}>
          <div className="flex flex-col gap-4">
            <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 ps-5 text-sm">
              <li>
                <code>Email</code> — {translate("studentLine")}
              </li>
              <li>
                <code>FirstName</code>, <code>LastName</code> —{" "}
                {translate("nameLine")}
              </li>
              <li>
                <code>Belt</code> — {translate("beltLine")}
              </li>
              <li>
                <code>AwardedAt</code> — {translate("dateLine")}
              </li>
              <li>
                <code>Notes</code> — {translate("notesLine")}
              </li>
            </ul>
            <InfoCallout tone="neutral">{translate("note")}</InfoCallout>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
