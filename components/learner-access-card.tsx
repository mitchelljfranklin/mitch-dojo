import { getFormatter, getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LearnerAccountToggleButton } from "@/components/learner-account-toggle-button";
import { DeleteLearnerAccountButton } from "@/components/learning/delete-learner-account-button";
import { RevokeLearnerInviteButton } from "@/components/revoke-learner-invite-button";
import type { LearnerAccessSummary } from "@/lib/db/learners";

export async function LearnerAccessCard({
  access,
  canManage,
}: {
  access: LearnerAccessSummary;
  canManage: boolean;
}) {
  const translate = await getTranslations("LearningInvite");
  const formatter = await getFormatter();
  const hasAnything = access.accounts.length > 0 || access.pendingInvite;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{translate("statusTitle")}</CardTitle>
        <CardDescription>{translate("statusSubtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {access.accounts.map((account) => (
          <div
            key={account.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <span>{account.email}</span>
            <div className="flex items-center gap-2">
              {account.disabled ? (
                <Badge variant="destructive">{translate("disabled")}</Badge>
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
            <div className="flex flex-col">
              <span>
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
            <RevokeLearnerInviteButton inviteId={access.pendingInvite.id} />
          </div>
        ) : null}

        {!hasAnything ? (
          <p className="text-muted-foreground">{translate("noAccounts")}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
