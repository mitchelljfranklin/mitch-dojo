import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { SectionCard } from "@/components/section-card";
import { LearnerAccountToggleButton } from "@/components/learner-account-toggle-button";
import { DeleteLearnerAccountButton } from "@/components/learning/delete-learner-account-button";
import { RevokeLearnerInviteButton } from "@/components/revoke-learner-invite-button";
import type { LearnerAccessSummary } from "@/lib/db/learners";

export async function LearnerAccessCard({
  access,
  canManage,
  canInvite = false,
  embedded = false,
}: {
  access: LearnerAccessSummary;
  canManage: boolean;
  canInvite?: boolean;
  embedded?: boolean;
}) {
  const translate = await getTranslations("LearningInvite");
  const formatter = await getFormatter();
  const hasAnything = access.accounts.length > 0 || access.pendingInvite;

  const content = (
    <div className="flex flex-col gap-3 text-sm">
      {access.accounts.map((account) => (
        <div
          key={account.id}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <span className="min-w-0 break-words" dir="auto">
            {account.email}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {account.disabled ? (
              <Badge
                variant="secondary"
                className="bg-muted text-muted-foreground"
              >
                {translate("disabled")}
              </Badge>
            ) : null}
            <Badge variant="secondary">
              {account.relationship === "GUARDIAN"
                ? translate("relationshipGuardian")
                : translate("relationshipSelf")}
            </Badge>
            {canManage ? (
              <>
                <LearnerAccountToggleButton
                  accountId={account.id}
                  disabled={account.disabled}
                />
                <DeleteLearnerAccountButton
                  accountId={account.id}
                  email={account.email}
                />
              </>
            ) : null}
          </div>
        </div>
      ))}

      {access.pendingInvite ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
          <div className="flex min-w-0 flex-col">
            <span className="break-words" dir="auto">
              {translate("pending", { email: access.pendingInvite.email })}
            </span>
            <span className="text-muted-foreground text-xs">
              {translate("expires", {
                date: formatter.dateTime(access.pendingInvite.expiresAt, {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                }),
              })}
            </span>
          </div>
          {canInvite ? (
            <RevokeLearnerInviteButton inviteId={access.pendingInvite.id} />
          ) : null}
        </div>
      ) : null}

      {!hasAnything ? (
        <p className="text-muted-foreground">{translate("noAccounts")}</p>
      ) : null}
    </div>
  );

  if (embedded) {
    return (
      <div className="bg-muted/20 rounded-lg border p-4">
        <p className="text-sm font-medium">{translate("statusTitle")}</p>
        <p className="text-muted-foreground mb-3 text-xs">
          {translate("statusSubtitle")}
        </p>
        {content}
      </div>
    );
  }

  return (
    <SectionCard
      title={translate("statusTitle")}
      description={translate("statusSubtitle")}
    >
      {content}
    </SectionCard>
  );
}
