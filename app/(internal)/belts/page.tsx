import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Award } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FlashToast } from "@/components/flash-toast";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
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
              <Link href="/classes">{translate("actions.viewCourses")}</Link>
            </Button>
            {canEdit ? (
              <>
                <AddDisciplineButton />
                <Button asChild variant="outline">
                  <Link href="/belts/import">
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
            <div key={discipline.id} className="relative">
              <Link href={`/belts/${discipline.id}`}>
                <Card className="hover:bg-accent/40 h-full transition-colors">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="truncate">
                        {discipline.name}
                      </CardTitle>
                      {discipline.isActive ? null : (
                        <Badge variant="outline" className="shrink-0">
                          {translate("card.inactive")}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="text-muted-foreground text-xs">
                    {translate("card.beltCount", {
                      count: discipline._count.beltRangeEntries,
                    })}{" "}
                    ·{" "}
                    {translate("card.courseCount", {
                      count: discipline._count.courses,
                    })}
                  </CardContent>
                </Card>
              </Link>
              {canEdit && discipline._count.courses === 0 ? (
                <form
                  id={`delete-discipline-${discipline.id}`}
                  action={deleteDisciplineAction}
                  className="absolute end-2 top-2"
                >
                  <input
                    type="hidden"
                    name="disciplineId"
                    value={discipline.id}
                  />
                  <ConfirmDialog
                    title={translate("delete.title", { name: discipline.name })}
                    description={translate("delete.description")}
                    confirmLabel={translate("delete.confirm")}
                    formId={`delete-discipline-${discipline.id}`}
                  >
                    <Button
                      type="submit"
                      size="sm"
                      variant="ghost"
                      className="text-destructive-text h-7 px-2 text-xs"
                    >
                      {translate("delete.confirm")}
                    </Button>
                  </ConfirmDialog>
                </form>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
