import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { listTrainers } from "@/lib/db/trainers";
import {
  getVerificationBadges,
  getVerificationSummaries,
} from "@/lib/db/verifications";

import { TrainersManager } from "./trainers-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Trainers");
  return { title: translate("metaTitle") };
}

export default async function TrainersPage() {
  const user = await requirePermission(PERMISSIONS.CLASSES_VIEW);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.CLASSES_EDIT);
  const canManageSettings = hasPermission(
    user.permissions,
    PERMISSIONS.SETTINGS_MANAGE,
  );
  const translate = await getTranslations("Trainers");

  const [trainers, summaries, badgeMap] = await Promise.all([
    listTrainers(),
    getVerificationSummaries(),
    getVerificationBadges(),
  ]);
  const empty = { expired: 0, expiring: 0, missing: 0 };
  const trainersWithVerifications = trainers.map((trainer) => ({
    ...trainer,
    verifications: summaries.get(trainer.id) ?? empty,
    verificationBadges: badgeMap.get(trainer.id) ?? [],
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={UserRound}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/classes">
                <BookOpen aria-hidden="true" className="size-4" />
                {translate("actions.viewCourses")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/classes/schedule">
                <CalendarDays aria-hidden="true" className="size-4" />
                {translate("actions.schedule")}
              </Link>
            </Button>
            {canManageSettings ? (
              <Button asChild variant="outline">
                <Link href="/admin/verifications">
                  <ClipboardCheck aria-hidden="true" className="size-4" />
                  {translate("actions.verificationTypes")}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <TrainersManager trainers={trainersWithVerifications} canEdit={canEdit} />
    </div>
  );
}
