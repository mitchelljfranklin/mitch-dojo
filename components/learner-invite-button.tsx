"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Loader2, Send, UserPlus } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { CopyLink } from "@/components/copy-link";
import { InfoCallout } from "@/components/info-callout";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  loadLearnerInviteTargetAction,
  sendLearnerInviteAction,
  type LearnerInviteSendState,
  type LearnerInviteTargetState,
} from "@/lib/actions/learners";

type LearnerInviteButtonProps = {
  studentId?: string;
  householdId?: string;
};

const selectClassName =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2";

type LoadedTarget = Extract<LearnerInviteTargetState, { ok: true }>["target"];

function LearnerInviteForm({
  studentId,
  householdId,
  target,
  smtpConfigured,
  onClose,
  onCompleted,
  busyRef,
}: {
  studentId?: string;
  householdId?: string;
  target: LoadedTarget;
  smtpConfigured: boolean;
  onClose: () => void;
  onCompleted: () => void;
  busyRef: React.RefObject<boolean>;
}) {
  const translate = useTranslations("LearningInvite");
  const translateCommon = useTranslations("Common");
  const formatter = useFormatter();
  const [state, formAction, isPending] = useActionState<
    LearnerInviteSendState,
    FormData
  >(sendLearnerInviteAction, undefined);
  useActionFeedback(state, { refresh: false });
  const success =
    state !== undefined && "ok" in state && state.ok ? state : null;
  useEffect(() => {
    busyRef.current = isPending;
    return () => {
      busyRef.current = false;
    };
  }, [isPending, busyRef]);
  useEffect(() => {
    if (success) onCompleted();
  }, [success, onCompleted]);
  const kindLabels = {
    student: translate("recipientKinds.student"),
    guardian: translate("recipientKinds.guardian"),
    household: translate("recipientKinds.household"),
  } as const;
  const singleRecipient =
    target.recipients.length === 1 ? target.recipients[0] : null;

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      {studentId ? (
        <input type="hidden" name="studentId" value={studentId} />
      ) : (
        <input type="hidden" name="householdId" value={householdId} />
      )}
      <p className="text-sm">
        <span className="text-muted-foreground">
          {translate("scopeLabel")}:{" "}
        </span>
        <span className="font-medium" dir="auto">
          {target.scopeLabel}
        </span>
      </p>

      {singleRecipient ? (
        <div className="flex flex-col gap-1">
          <span className="text-muted-foreground font-subtext text-sm font-medium">
            {translate("recipient")}
          </span>
          <input
            type="hidden"
            name="recipientKey"
            value={singleRecipient.value}
          />
          <div className="rounded-md border p-2 text-sm">
            <span className="font-medium">
              {kindLabels[singleRecipient.kind]}
            </span>
            <span className="block text-xs break-words" dir="auto">
              {singleRecipient.email}
            </span>
          </div>
        </div>
      ) : (
        <FormField label={translate("recipient")} htmlFor="invite-recipient">
          <select
            id="invite-recipient"
            name="recipientKey"
            defaultValue={target.recipients[0]?.value}
            className={selectClassName}
          >
            {target.recipients.map((recipient) => (
              <option key={recipient.value} value={recipient.value}>
                {kindLabels[recipient.kind]} — {recipient.email}
              </option>
            ))}
          </select>
        </FormField>
      )}

      {!smtpConfigured ? (
        <InfoCallout tone="warning" title={translate("smtpTitle")}>
          {translate("smtpFallback")}
        </InfoCallout>
      ) : null}

      {state && "error" in state ? (
        <p className="text-destructive-text text-sm break-words" role="alert">
          {state.error}
        </p>
      ) : null}

      {success ? (
        <div
          className="flex flex-col gap-3 rounded-xl border p-3"
          role="status"
        >
          <p className="text-sm break-words">{success.message}</p>
          <div className="flex flex-col gap-1">
            <span className="text-muted-foreground text-xs font-medium">
              {translate("inviteLinkLabel")}
            </span>
            <CopyLink
              value={success.inviteUrl}
              ariaLabel={translate("inviteLinkLabel")}
            />
          </div>
          <p className="text-muted-foreground text-xs">
            {translate("expires", {
              date: formatter.dateTime(new Date(success.expiresAt), {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }),
            })}
          </p>
        </div>
      ) : null}

      <SheetFooter className="px-0">
        {success ? (
          <Button type="button" onClick={onClose}>
            {translateCommon("done")}
          </Button>
        ) : (
          <>
            <SubmitButton
              type="submit"
              pending={isPending}
              disabled={isPending}
              icon={<Send aria-hidden="true" className="size-4" />}
            >
              {isPending
                ? smtpConfigured
                  ? translate("sending")
                  : translate("creatingLink")
                : smtpConfigured
                  ? translate("send")
                  : translate("createLink")}
            </SubmitButton>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              {translateCommon("cancel")}
            </Button>
          </>
        )}
      </SheetFooter>
    </ActionForm>
  );
}

export function LearnerInviteButton({
  studentId,
  householdId,
}: LearnerInviteButtonProps) {
  const translate = useTranslations("LearningInvite");
  const translateCommon = useTranslations("Common");
  const router = useRouter();
  const { open, close, onOpenChange, triggerRef } = useActionSheet();
  const completedRef = useRef(false);
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  const [loadResult, setLoadResult] = useState<LearnerInviteTargetState | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  function handleClose() {
    if (busyRef.current) return;
    const shouldRefresh = completedRef.current;
    completedRef.current = false;
    close();
    if (shouldRefresh) router.refresh();
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
    } else {
      handleClose();
    }
  }

  async function loadTarget() {
    const requestId = ++requestRef.current;
    setLoading(true);
    setLoadFailed(false);
    setLoadResult(null);
    try {
      const result = await loadLearnerInviteTargetAction(
        studentId ?? null,
        householdId ?? null,
      );
      if (requestRef.current === requestId) setLoadResult(result);
    } catch {
      if (requestRef.current === requestId) setLoadFailed(true);
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }

  function handleOpen() {
    completedRef.current = false;
    onOpenChange(true);
    void loadTarget();
  }

  const loadedTarget =
    loadResult !== null && "ok" in loadResult ? loadResult : null;

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        ref={triggerRef}
        onClick={handleOpen}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        {translate("send")}
      </Button>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{translate("sheetTitle")}</SheetTitle>
            <SheetDescription>{translate("sheetDescription")}</SheetDescription>
          </SheetHeader>
          {loading ? (
            <p
              className="text-muted-foreground flex items-center gap-2 px-4 text-sm"
              role="status"
            >
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {translate("loading")}
            </p>
          ) : loadFailed ? (
            <p className="text-destructive-text px-4 text-sm" role="alert">
              {translate("loadFailed")}
            </p>
          ) : loadResult && "error" in loadResult ? (
            <p className="text-destructive-text px-4 text-sm" role="alert">
              {loadResult.error}
            </p>
          ) : loadedTarget ? (
            <LearnerInviteForm
              key={open ? "open" : "closed"}
              studentId={studentId}
              householdId={householdId}
              target={loadedTarget.target}
              smtpConfigured={loadedTarget.smtpConfigured}
              onClose={handleClose}
              onCompleted={() => {
                completedRef.current = true;
              }}
              busyRef={busyRef}
            />
          ) : null}
          {!loadedTarget ? (
            <SheetFooter className="px-4">
              {loadFailed ? (
                <Button type="button" onClick={() => void loadTarget()}>
                  {translate("retry")}
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={handleClose}>
                {translateCommon("cancel")}
              </Button>
            </SheetFooter>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
