import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Trash2, Users } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { Button } from "@/components/ui/button";
import { Link as UiLink } from "@/components/ui/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { deleteHouseholdAction } from "@/lib/actions/households";
import { listHouseholds } from "@/lib/db/households";
import { getHouseholdLearnerAccess } from "@/lib/db/learners";
import { LearnerAccessCard } from "@/components/learner-access-card";

import { CreateHouseholdSheet } from "./create-household-form";
import { EditHouseholdSheet } from "./edit-household-sheet";
import { LearnerInviteButton } from "@/components/learner-invite-button";

import { SendPortalLinkButton } from "./send-portal-link-button";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Students.households");
  return { title: translate("metaTitle") };
}

export default async function HouseholdsPage() {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const translate = await getTranslations("Students.households");
  const translateStudents = await getTranslations("Students");
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const canInviteToLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_INVITE,
  );
  const canManageLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const households = await listHouseholds();
  const householdAccess = new Map(
    canInviteToLearning || canManageLearning
      ? await Promise.all(
          households.map(
            async (household) =>
              [
                household.id,
                await getHouseholdLearnerAccess(household.id),
              ] as const,
          ),
        )
      : [],
  );

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          { label: translateStudents("title"), href: "/students" },
          { label: translate("title") },
        ]}
      />
      <PageHeader
        icon={Users}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          canEdit && households.length > 0 ? (
            <CreateHouseholdSheet />
          ) : undefined
        }
      />

      <SectionCard
        title={translate("allTitle")}
        description={translate("allDescription")}
      >
        <div className="flex flex-col gap-2">
          {households.length === 0 ? (
            <EmptyState
              compact
              icon="students"
              title={translate("empty")}
              description=""
              action={canEdit ? <CreateHouseholdSheet /> : undefined}
            />
          ) : (
            households.map((household) => {
              const access = householdAccess.get(household.id);
              return (
                <div
                  key={household.id}
                  className="flex flex-col gap-3 rounded-md border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium" dir="auto">
                        {household.name}
                      </span>
                      <span
                        className="text-muted-foreground text-xs"
                        dir="auto"
                      >
                        {[
                          household.contactName,
                          household.contactEmail,
                          household.contactPhone,
                        ]
                          .filter(Boolean)
                          .join(" · ") || translate("noContact")}
                      </span>
                      <span
                        className="text-muted-foreground text-xs"
                        dir="auto"
                      >
                        {translate("members", {
                          count: household.members.length,
                        })}
                        {household.members.length > 0
                          ? `: ${household.members.map((member) => `${member.firstName} ${member.lastName}`).join(", ")}`
                          : ""}
                      </span>
                    </div>
                    {canEdit || canInviteToLearning ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {canEdit ? (
                          <>
                            <EditHouseholdSheet
                              household={{
                                id: household.id,
                                name: household.name,
                                contactName: household.contactName,
                                contactEmail: household.contactEmail,
                                contactPhone: household.contactPhone,
                              }}
                            />
                            <SendPortalLinkButton householdId={household.id} />
                          </>
                        ) : null}
                        {canInviteToLearning ? (
                          <LearnerInviteButton householdId={household.id} />
                        ) : null}
                        {canEdit ? (
                          <form
                            id={`delete-household-${household.id}`}
                            action={deleteHouseholdAction}
                          >
                            <input
                              type="hidden"
                              name="householdId"
                              value={household.id}
                            />
                            <ConfirmDialog
                              title={translate("deleteTitle")}
                              description={translate("deleteDescription", {
                                name: household.name,
                              })}
                              confirmLabel={translate("delete")}
                              formId={`delete-household-${household.id}`}
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="text-destructive-text"
                              >
                                <Trash2 aria-hidden="true" className="size-4" />
                                {translate("delete")}
                              </Button>
                            </ConfirmDialog>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  {access &&
                  (access.accounts.length > 0 || access.pendingInvite) ? (
                    <LearnerAccessCard
                      access={access}
                      canManage={canManageLearning}
                      canInvite={canInviteToLearning}
                      embedded
                    />
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </SectionCard>

      <InfoCallout tone="neutral">
        <p className="text-xs">
          {translate("tipBefore")}{" "}
          <UiLink href="/students">{translate("tipLink")}</UiLink>
          {translate("tipAfter")}
        </p>
      </InfoCallout>
    </div>
  );
}
