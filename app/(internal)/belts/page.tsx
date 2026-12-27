import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Award, GraduationCap, Trash2, Upload } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { AddDisciplineButton } from "./add-discipline-button";
import { deleteDisciplineAction } from "@/lib/actions/belts";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { listDisciplines } from "@/lib/db/belts";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Belts");
  return { title: translate("metaTitle") };
}

type BeltsPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function BeltsPage({ searchParams }: BeltsPageProps) {
  const user = await requirePermission(PERMISSIONS.BELTS_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.BELTS_EDIT);
  const disciplines = await listDisciplines();
  const query = await searchParams;
  const translate = await getTranslations("Belts");

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs segments={[{ label: translate("title") }]} />
      {query.disciplineError ? (
        <FlashToast variant="error" message={query.disciplineError} />
      ) : null}
      <PageHeader
        icon={Award}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/classes">
                <GraduationCap aria-hidden="true" className="size-4" />
                {translate("actions.viewCourses")}
              </Link>
            </Button>
            {canEdit ? (
              <>
                <AddDisciplineButton />
                <Button asChild variant="outline">
                  <Link href="/belts/import">
                    <Upload aria-hidden="true" className="size-4" />
                    {translate("actions.importHistory")}
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {disciplines.length === 0 ? (
        <EmptyState
          icon="belts"
          title={translate("empty.title")}
          description={translate("empty.description")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {disciplines.map((discipline) => (
            <SectionCard
              key={discipline.id}
              className="h-full"
              header={
                <div className="border-border/60 flex items-start justify-between gap-2 border-b px-6 py-4">
                  <h2 className="min-w-0 truncate text-base font-semibold">
                    <Link
                      href={`/belts/${discipline.id}`}
                      className="focus-visible:ring-ring/50 rounded-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
                      dir="auto"
                    >
                      {discipline.name}
                    </Link>
                  </h2>
                  <div className="flex shrink-0 items-center gap-1">
                    {discipline.isActive ? null : (
                      <Badge variant="outline" className="shrink-0">
                        {translate("card.inactive")}
                      </Badge>
                    )}
                    {canEdit && discipline._count.courses === 0 ? (
                      <form
                        id={`delete-discipline-${discipline.id}`}
                        action={deleteDisciplineAction}
                      >
                        <input
                          type="hidden"
                          name="disciplineId"
                          value={discipline.id}
                        />
                        <ConfirmDialog
                          title={translate("delete.title", {
                            name: discipline.name,
                          })}
                          description={translate("delete.description")}
                          confirmLabel={translate("delete.confirm")}
                          formId={`delete-discipline-${discipline.id}`}
                        >
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="text-destructive-text"
                            aria-label={`${translate("delete.confirm")} ${discipline.name}`}
                          >
                            <Trash2 aria-hidden="true" className="size-4" />
                          </Button>
                        </ConfirmDialog>
                      </form>
                    ) : null}
                  </div>
                </div>
              }
            >
              <p className="text-muted-foreground text-sm">
                {translate("card.beltCount", {
                  count: discipline._count.beltRangeEntries,
                })}{" "}
                ·{" "}
                {translate("card.courseCount", {
                  count: discipline._count.courses,
                })}
              </p>
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}
