import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Award } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { getDisciplineProgress, getDisciplineWithBelts } from "@/lib/db/belts";

import { BeltLadderManager } from "./belt-ladder-manager";
import { ProgressTable } from "./progress-table";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts");
  return { title: translate("discipline.metaTitle") };
}

type DisciplineProgressPageProps = {
  params: Promise<{ disciplineId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function DisciplineProgressPage({
  params,
  searchParams,
}: DisciplineProgressPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const translate = await getTranslations("Belts");

  const { disciplineId } = await params;
  const query = await searchParams;
  const [progress, withBelts] = await Promise.all([
    getDisciplineProgress(disciplineId),
    getDisciplineWithBelts(disciplineId),
  ]);
  if (!progress.discipline || !withBelts) {
    notFound();
  }

  const belts = progress.belts.map((belt) => ({
    id: belt.id,
    name: belt.name,
    colorHex: belt.colorHex,
    order: belt.order,
    requiredTrainings: belt.requiredTrainings,
  }));

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translate("title"), href: "/belts" },
          { label: progress.discipline.name },
        ]}
      />
      {query.beltError ? (
        <FlashToast variant="error" message={query.beltError} />
      ) : null}

      <PageHeader
        icon={Award}
        title={progress.discipline.name}
        meta={
          <>
            <Badge variant="outline">
              {translate("discipline.beltsBadge", {
                count: progress.belts.length,
              })}
            </Badge>
            {progress.discipline.isActive ? null : (
              <Badge
                variant="secondary"
                className="bg-muted text-muted-foreground"
              >
                {translate("discipline.inactive")}
              </Badge>
            )}
          </>
        }
        actions={
          <Button asChild variant="outline">
            <Link href={`/belts/${disciplineId}/gradings`}>
              <Award aria-hidden="true" className="size-4" />
              {translate("discipline.gradings")}
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-5 lg:items-start">
        <div className="lg:col-span-3">
          <ProgressTable
            disciplineId={disciplineId}
            belts={belts}
            rows={progress.rows}
            canEdit={canEdit}
          />
        </div>
        <div className="lg:col-span-2">
          <BeltLadderManager
            disciplineId={disciplineId}
            belts={belts}
            canEdit={canEdit}
          />
        </div>
      </div>
    </div>
  );
}
