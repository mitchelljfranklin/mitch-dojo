import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { RotateCcw, Trash2, UserPlus, Users } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link as UiLink } from "@/components/ui/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS, hasPermission } from "@/lib/permissions";
import { deleteHouseholdAction } from "@/lib/actions/households";
import {
  getHouseholdConsentSummaries,
  getHouseholdOutstandingBalances,
  getHouseholdPortalLinkStates,
  listHouseholdStudentOptions,
  listHouseholds,
  type HouseholdPortalLinkState,
} from "@/lib/db/households";
import {
  getHouseholdsLearnerAccess,
  type LearnerAccessSummary,
} from "@/lib/db/learners";
import { LearnerAccessCard } from "@/components/learner-access-card";
import { getMembershipsSettings } from "@/lib/settings";
import {
  parseHouseholdPortalState,
  type HouseholdPortalState,
} from "@/lib/schemas/household";
import { cn } from "@/lib/utils";
import type { StudentStatus } from "@/lib/schemas/student";

import { CreateHouseholdSheet } from "./create-household-form";
import { EditHouseholdSheet } from "./edit-household-sheet";
import { LearnerInviteButton } from "@/components/learner-invite-button";

import { SendPortalLinkButton } from "./send-portal-link-button";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Students.households");
  return { title: translate("metaTitle") };
}

const MEMBER_STATUS_CLASSES: Record<StudentStatus, string> = {
  TRIAL: "bg-info/10 text-info-text",
  ACTIVE: "bg-success/10 text-success-text",
  INACTIVE: "bg-muted text-muted-foreground",
  ALUMNI: "bg-secondary text-secondary-foreground",
};

const PORTAL_STATE_LABEL_KEYS: Record<
  Exclude<HouseholdPortalState, "all">,
  string
> = {
  linked: "portalStateLinked",
  pending: "portalStatePending",
  none: "portalStateNone",
};

export default async function HouseholdsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requirePermission(PERMISSIONS.STUDENTS_VIEW);
  const translate = await getTranslations("Students.households");
  const translateStudents = await getTranslations("Students");
  const formatter = await getFormatter();
  const query = normalizeSearchParams(await searchParams);
  const canEdit = hasPermission(user.permissions, PERMISSIONS.STUDENTS_EDIT);
  const canCreate = hasPermission(
    user.permissions,
    PERMISSIONS.STUDENTS_CREATE,
  );
  const canCreateHousehold = canEdit || canCreate;
  const canViewMemberships = hasPermission(
    user.permissions,
    PERMISSIONS.MEMBERSHIPS_VIEW,
  );
  const canInviteToLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_INVITE,
  );
  const canManageLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  const canViewLearning = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_VIEW,
  );
  const canViewLearnerAccess =
    canViewLearning || canInviteToLearning || canManageLearning;

  const allHouseholds = await listHouseholds();
  const householdIds = allHouseholds.map((household) => household.id);
  const now = new Date();
  const [
    accessByHousehold,
    consentSummaries,
    balances,
    portalLinkStates,
    membershipsSettings,
    householdStudentOptions,
  ] = await Promise.all([
    canViewLearnerAccess
      ? getHouseholdsLearnerAccess(householdIds, now)
      : Promise.resolve(new Map<string, LearnerAccessSummary>()),
    getHouseholdConsentSummaries(
      allHouseholds.map((household) => ({
        id: household.id,
        memberIds: household.members.map((member) => member.id),
      })),
    ),
    canViewMemberships
      ? getHouseholdOutstandingBalances(householdIds)
      : Promise.resolve(new Map<string, number>()),
    canViewLearnerAccess
      ? getHouseholdPortalLinkStates(householdIds, now)
      : Promise.resolve(new Map<string, HouseholdPortalLinkState>()),
    canViewMemberships ? getMembershipsSettings() : Promise.resolve(null),
    canEdit ? listHouseholdStudentOptions() : Promise.resolve([]),
  ]);
  const currency = membershipsSettings?.currency ?? "USD";
  const money = (cents: number) => {
    try {
      return formatter.number(cents / 100, { style: "currency", currency });
    } catch {
      return `${(cents / 100).toFixed(2)} ${currency}`;
    }
  };
  const formatDay = (value: Date) =>
    formatter.dateTime(value, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const searchTerm = (query.q ?? "").trim().slice(0, 100);
  const portalState = parseHouseholdPortalState(query.portalState);
  const normalizedSearch = searchTerm.toLowerCase();
  const filteredHouseholds = allHouseholds.filter((household) => {
    if (normalizedSearch) {
      const haystack = [
        household.name,
        household.contactName,
        household.contactEmail,
        household.contactPhone,
        ...household.members.map(
          (member) => `${member.firstName} ${member.lastName}`,
        ),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedSearch)) return false;
    }
    if (canViewLearnerAccess && portalState !== "all") {
      const access = accessByHousehold.get(household.id);
      const hasAccount = (access?.accounts.length ?? 0) > 0;
      const hasPending = Boolean(access?.pendingInvite);
      if (portalState === "linked" && !hasAccount) return false;
      if (portalState === "pending" && (hasAccount || !hasPending))
        return false;
      if (portalState === "none" && (hasAccount || hasPending)) return false;
    }
    return true;
  });
  const hasFilters =
    searchTerm.length > 0 || (canViewLearnerAccess && portalState !== "all");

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
          canCreateHousehold ? (
            <CreateHouseholdSheet
              students={householdStudentOptions}
              canEditRoster={canEdit}
              canCreate={canCreate}
              canSendPortalLink={canEdit}
            />
          ) : undefined
        }
      />

      {allHouseholds.length > 0 ? (
        <form>
          <FilterSearchBar
            buttonLabel={translate("filter")}
            search={
              <FilterField
                label={translate("searchLabel")}
                htmlFor="household-search"
              >
                <Input
                  id="household-search"
                  name="q"
                  placeholder={translate("searchPlaceholder")}
                  defaultValue={searchTerm}
                  className="w-56"
                />
              </FilterField>
            }
            trailing={
              <>
                {canViewLearnerAccess ? (
                  <FilterField
                    label={translate("portalStateLabel")}
                    htmlFor="household-portal-state"
                  >
                    <AutoSubmitSelect
                      name="portalState"
                      defaultValue={portalState === "all" ? "" : portalState}
                      key={`portal-${portalState}`}
                      emptyOptionLabel={translate("portalStateAll")}
                      id="household-portal-state"
                      className="w-44"
                      ariaLabel={translate("portalStateAria")}
                      options={(["linked", "pending", "none"] as const).map(
                        (state) => ({
                          value: state,
                          label: translate(PORTAL_STATE_LABEL_KEYS[state]),
                        }),
                      )}
                    />
                  </FilterField>
                ) : null}
                {hasFilters ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/students/households">
                      <RotateCcw aria-hidden="true" className="size-4" />
                      {translate("clearFilters")}
                    </Link>
                  </Button>
                ) : null}
              </>
            }
          />
        </form>
      ) : null}

      <SectionCard
        title={translate("allTitle")}
        description={translate("allDescription")}
      >
        <div className="flex flex-col gap-3">
          {allHouseholds.length === 0 ? (
            <EmptyState
              compact
              icon="students"
              title={translate("empty")}
              description=""
            />
          ) : filteredHouseholds.length === 0 ? (
            <EmptyState
              compact
              icon="students"
              title={translate("filteredEmpty")}
              description=""
              action={
                <UiLink href="/students/households">
                  {translate("clearFilters")}
                </UiLink>
              }
            />
          ) : (
            filteredHouseholds.map((household) => {
              const access = canViewLearnerAccess
                ? accessByHousehold.get(household.id)
                : undefined;
              const consent = consentSummaries.get(household.id);
              const portalLink = portalLinkStates.get(household.id);
              const portalLabel =
                access && access.accounts.length > 0
                  ? translate("portalLinkedBadge")
                  : access?.pendingInvite
                    ? translate("portalPendingBadge")
                    : translate("portalNoneBadge");
              const portalClass =
                access && access.accounts.length > 0
                  ? "bg-success/10 text-success-text"
                  : access?.pendingInvite
                    ? "bg-info/10 text-info-text"
                    : "bg-muted text-muted-foreground";
              return (
                <div
                  key={household.id}
                  className="border-border/70 flex flex-col gap-3 rounded-lg border p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium" dir="auto">
                          {household.name}
                        </span>
                        {access ? (
                          <Badge
                            variant="secondary"
                            className={cn("text-xs", portalClass)}
                          >
                            {portalLabel}
                          </Badge>
                        ) : null}
                        {consent ? (
                          consent.total === 0 ? (
                            <Badge
                              variant="secondary"
                              className="bg-muted text-muted-foreground text-xs"
                            >
                              {translate("consentNone")}
                            </Badge>
                          ) : consent.current ? (
                            <Badge
                              variant="secondary"
                              className="bg-success/10 text-success-text text-xs"
                            >
                              {translate("consentCurrent")}
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="bg-warning/10 text-warning-text text-xs"
                            >
                              {translate("consentProgress", {
                                signed: consent.signed,
                                total: consent.total,
                              })}
                            </Badge>
                          )
                        ) : null}
                        {consent && consent.needsReSign > 0 ? (
                          <Badge
                            variant="secondary"
                            className="bg-warning/10 text-warning-text text-xs"
                          >
                            {translate("consentReSign", {
                              count: consent.needsReSign,
                            })}
                          </Badge>
                        ) : null}
                      </div>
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
                      {household.notes ? (
                        <p
                          className="text-muted-foreground max-w-2xl text-xs whitespace-pre-wrap"
                          dir="auto"
                        >
                          <span className="font-medium">
                            {translate("notes")}:
                          </span>{" "}
                          {household.notes}
                        </p>
                      ) : null}
                    </div>
                    {canEdit ||
                    canCreate ||
                    canInviteToLearning ||
                    canManageLearning ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {canCreate ? (
                          <Button asChild size="sm" variant="outline">
                            <Link
                              href={`/students/new?householdId=${household.id}`}
                            >
                              <UserPlus aria-hidden="true" className="size-4" />
                              {translate("addChild")}
                            </Link>
                          </Button>
                        ) : null}
                        {canEdit ? (
                          <>
                            <EditHouseholdSheet
                              household={{
                                id: household.id,
                                name: household.name,
                                contactName: household.contactName,
                                contactEmail: household.contactEmail,
                                contactPhone: household.contactPhone,
                                notes: household.notes,
                                studentIds: household.members.map(
                                  (member) => member.id,
                                ),
                              }}
                              students={householdStudentOptions}
                              canCreate={canCreate}
                              canSendPortalLink={canEdit}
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

                  {household.members.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      {translate("noMembers")}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {household.members.map((member) => (
                        <div
                          key={member.id}
                          className="border-border/60 bg-muted/20 flex flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs"
                        >
                          <Link
                            href={`/students/${member.id}`}
                            className="focus-visible:ring-ring/50 font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
                            dir="auto"
                          >
                            {member.firstName} {member.lastName}
                          </Link>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-xs",
                              MEMBER_STATUS_CLASSES[member.status],
                            )}
                          >
                            {translateStudents(`status.${member.status}`)}
                          </Badge>
                          <span className="inline-flex items-center gap-1.5">
                            {member.beltColorHex ? (
                              <span
                                aria-hidden="true"
                                className="border-border size-2.5 shrink-0 rounded-full border"
                                style={{ backgroundColor: member.beltColorHex }}
                              />
                            ) : null}
                            {member.beltName ? (
                              <span dir="auto">{member.beltName}</span>
                            ) : (
                              <span className="text-muted-foreground">
                                {translate("memberUnranked")}
                              </span>
                            )}
                          </span>
                          {member.primaryLocationName ? (
                            <span className="text-muted-foreground" dir="auto">
                              {member.primaryLocationName}
                            </span>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    {canViewMemberships ? (
                      <span className="text-foreground tabular-nums">
                        {translate("outstandingBalance", {
                          amount: money(balances.get(household.id) ?? 0),
                        })}
                      </span>
                    ) : null}
                    {canViewLearnerAccess ? (
                      <span>
                        {translate("portalLinkLabel")}:{" "}
                        {portalLink
                          ? translate(
                              portalLink.active
                                ? "portalLinkActive"
                                : "portalLinkExpired",
                              { date: formatDay(portalLink.expiresAt) },
                            )
                          : translate("portalLinkNever")}
                      </span>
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

      <InfoCallout tone="neutral" title={translate("inheritanceTitle")}>
        <p className="text-xs">{translate("inheritanceBody")}</p>
        <p className="mt-1 text-xs">
          {translate("tipBefore")}{" "}
          <UiLink href="/students">{translate("tipLink")}</UiLink>
          {translate("tipAfter")}
        </p>
      </InfoCallout>
    </div>
  );
}
