import { getFormatter, getTranslations } from "next-intl/server";
import { RotateCcw } from "lucide-react";

import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { EmptyState } from "@/components/empty-state";
import { FilterField } from "@/components/filter-bar";
import { FilterSearchBar } from "@/components/filter-search-bar";
import { DeleteLearnerAccountButton } from "@/components/learning/delete-learner-account-button";
import { LearnerAccountToggleButton } from "@/components/learner-account-toggle-button";
import { LearnerInviteButton } from "@/components/learner-invite-button";
import { RevokeLearnerInviteButton } from "@/components/revoke-learner-invite-button";
import { SectionCard } from "@/components/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import type { LearnerAccessOverviewRow } from "@/lib/db/learners";
import type { LearningAccessFilter } from "@/lib/learning/access-filter";

type Props = {
  rows: LearnerAccessOverviewRow[];
  totalCount: number;
  search: string;
  accessFilter: LearningAccessFilter;
  canInvite: boolean;
  canManage: boolean;
};

export async function LearningLearnersOverview({
  rows,
  totalCount,
  search,
  accessFilter,
  canInvite,
  canManage,
}: Props) {
  const translate = await getTranslations("AdminLearning.learners");
  const translateInvite = await getTranslations("LearningInvite");
  const translateStudents = await getTranslations("Students");
  const formatter = await getFormatter();
  const hasFilters = search.length > 0 || accessFilter !== "all";

  return (
    <>
      {totalCount > 0 ? (
        <form>
          <FilterSearchBar
            buttonLabel={translate("filter")}
            search={
              <FilterField
                label={translate("searchLabel")}
                htmlFor="learning-learners-search"
              >
                <Input
                  key={`search-${search}`}
                  id="learning-learners-search"
                  name="q"
                  placeholder={translate("searchPlaceholder")}
                  defaultValue={search}
                  className="w-full sm:w-64"
                />
              </FilterField>
            }
            trailing={
              <>
                <FilterField
                  label={translate("filterLabel")}
                  htmlFor="learning-learners-access"
                >
                  <AutoSubmitSelect
                    name="access"
                    key={`access-${accessFilter}`}
                    defaultValue={accessFilter === "all" ? "" : accessFilter}
                    emptyOptionLabel={translate("filterAll")}
                    id="learning-learners-access"
                    className="w-full sm:w-52"
                    ariaLabel={translate("filterLabel")}
                    options={(
                      ["linked", "pending", "none", "disabled"] as const
                    ).map((value) => ({
                      value,
                      label: translate(`filters.${value}`),
                    }))}
                  />
                </FilterField>
                {hasFilters ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/admin/learning/learners" variant="unstyled">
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
        title={translate("listTitle")}
        description={translate("listDescription", {
          shown: rows.length,
          total: totalCount,
        })}
      >
        <div className="flex flex-col gap-3">
          {totalCount === 0 ? (
            <EmptyState
              compact
              icon="students"
              title={translate("emptyTitle")}
              description={translate("emptyDescription")}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              compact
              icon="students"
              title={translate("filteredEmpty")}
              description=""
              action={
                <Link href="/admin/learning/learners">
                  {translate("clearFilters")}
                </Link>
              }
            />
          ) : (
            <ul className="divide-border/70 divide-y rounded-lg border">
              {rows.map((row) => {
                const hasAccess =
                  row.accounts.length > 0 || Boolean(row.pendingInvite);
                return (
                  <li key={row.id} className="flex flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/students/${row.id}`}
                            variant="unstyled"
                            className="focus-visible:ring-ring/50 rounded-sm text-sm font-medium outline-none hover:underline focus-visible:ring-2"
                            dir="auto"
                          >
                            {row.firstName} {row.lastName}
                          </Link>
                          <Badge variant="secondary" className="text-xs">
                            {translateStudents(`status.${row.status}`)}
                          </Badge>
                          {row.household ? (
                            <Badge
                              variant="outline"
                              className="text-xs"
                              dir="auto"
                            >
                              {row.household.name}
                            </Badge>
                          ) : null}
                        </div>
                        <span
                          className="text-muted-foreground text-xs break-words"
                          dir="auto"
                        >
                          {[
                            ...new Set(
                              [
                                row.email,
                                row.guardianEmail,
                                row.household?.contactEmail,
                              ].filter(
                                (value): value is string =>
                                  typeof value === "string" &&
                                  value.trim().length > 0,
                              ),
                            ),
                          ].join(" · ") || translate("noEmail")}
                        </span>
                      </div>
                      {canInvite ? (
                        <LearnerInviteButton studentId={row.id} />
                      ) : null}
                    </div>

                    {hasAccess ? (
                      <div className="bg-muted/20 flex flex-col gap-2 rounded-md border p-3 text-sm">
                        {row.accounts.map((account) => (
                          <div
                            key={account.id}
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="min-w-0 break-words" dir="auto">
                                {account.email}
                              </span>
                              <Badge variant="secondary" className="text-xs">
                                {account.relationship === "GUARDIAN"
                                  ? translateInvite("relationshipGuardian")
                                  : translateInvite("relationshipSelf")}
                              </Badge>
                              {account.disabled ? (
                                <Badge
                                  variant="secondary"
                                  className="bg-muted text-muted-foreground text-xs"
                                >
                                  {translateInvite("disabled")}
                                </Badge>
                              ) : null}
                            </div>
                            {canManage ? (
                              <div className="flex flex-wrap items-center gap-1">
                                <LearnerAccountToggleButton
                                  accountId={account.id}
                                  disabled={account.disabled}
                                />
                                <DeleteLearnerAccountButton
                                  accountId={account.id}
                                  email={account.email}
                                />
                              </div>
                            ) : null}
                          </div>
                        ))}
                        {row.pendingInvite ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
                            <div className="flex min-w-0 flex-col">
                              <span className="break-words" dir="auto">
                                {translateInvite("pending", {
                                  email: row.pendingInvite.email,
                                })}
                              </span>
                              <span className="text-muted-foreground text-xs">
                                {translateInvite("expires", {
                                  date: formatter.dateTime(
                                    row.pendingInvite.expiresAt,
                                    {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                    },
                                  ),
                                })}
                              </span>
                            </div>
                            {canInvite ? (
                              <RevokeLearnerInviteButton
                                inviteId={row.pendingInvite.id}
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <Badge
                        variant="outline"
                        className="bg-muted/40 text-muted-foreground w-fit text-xs"
                      >
                        {translate("noAccess")}
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </SectionCard>
    </>
  );
}
