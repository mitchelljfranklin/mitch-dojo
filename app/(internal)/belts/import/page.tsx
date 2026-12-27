import { Breadcrumbs } from "@/components/breadcrumbs";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Award } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listDisciplines } from "@/lib/db/belts";

import { BeltImportForm } from "./import-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts.import");
  return { title: translate("metaTitle") };
}

export default async function ImportBeltHistoryPage() {
  await requirePermission(PERMISSIONS.BELTS_EDIT);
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
      <SectionCard
        title={translate("cardTitle")}
        description={translate("cardDescription")}
      >
        <div className="flex max-w-3xl flex-col gap-4">
          <div className="text-sm">
            <p className="mb-2 font-medium">{translate("columns")}</p>
            <ul className="text-muted-foreground list-disc ps-5 text-xs">
              <li>
                <code>Email</code> — {translate("studentLine")}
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
            <p className="text-muted-foreground mt-2 text-xs">
              {translate("note")}
            </p>
          </div>
          {activeDisciplines.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {translate("noDisciplines")}
            </p>
          ) : (
            <BeltImportForm
              disciplines={activeDisciplines.map((discipline) => ({
                id: discipline.id,
                name: discipline.name,
              }))}
            />
          )}
        </div>
      </SectionCard>
    </div>
  );
}
