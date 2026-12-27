import { Breadcrumbs } from "@/components/breadcrumbs";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GraduationCap } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { CourseForm } from "@/components/course-form";
import { createCourseAction } from "@/lib/actions/courses";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listAssignableLocations } from "@/lib/db/locations";
import { listDisciplines } from "@/lib/db/belts";
import { listTrainers } from "@/lib/db/trainers";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Classes");
  return { title: translate("page.newTitle") };
}

export default async function NewCoursePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePermission(PERMISSIONS.CLASSES_EDIT);
  const translate = await getTranslations("Classes");
  const query = await searchParams;
  const [locations, disciplines, trainers] = await Promise.all([
    listAssignableLocations(),
    listDisciplines(),
    listTrainers(),
  ]);
  const requestedLocationId = query.locationId;
  const defaultLocationId = locations.some(
    (location) => location.id === requestedLocationId,
  )
    ? requestedLocationId
    : undefined;
  const parsedWeekday = Number(query.weekday);
  const defaultWeekday =
    Number.isInteger(parsedWeekday) && parsedWeekday >= 0 && parsedWeekday <= 6
      ? parsedWeekday
      : undefined;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translate("title"), href: "/classes" },
          { label: translate("page.newBreadcrumb") },
        ]}
      />
      <PageHeader
        icon={GraduationCap}
        title={translate("page.newTitle")}
        description={translate("page.createDescription")}
      />
      <SectionCard title={translate("page.detailsTitle")}>
        <div className="max-w-2xl">
          <CourseForm
            action={createCourseAction}
            locations={locations}
            disciplines={disciplines.map((discipline) => ({
              id: discipline.id,
              name: discipline.name,
              isActive: discipline.isActive,
            }))}
            trainers={trainers.map((trainer) => ({
              id: trainer.id,
              name: trainer.name,
            }))}
            submitLabel={translate("form.create")}
            defaultLocationId={defaultLocationId}
            defaultWeekday={defaultWeekday}
          />
        </div>
      </SectionCard>
    </div>
  );
}
