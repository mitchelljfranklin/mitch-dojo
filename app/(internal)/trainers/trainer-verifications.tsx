"use client";

import { useCallback, useEffect, useState } from "react";
import { useActionState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useActionSheet } from "@/hooks/use-action-sheet";
import {
  useSheetPendingClose,
  useSheetPendingLock,
} from "@/hooks/use-sheet-pending";
import {
  deleteTrainerVerificationAction,
  saveTrainerVerificationAction,
  type VerificationActionState,
} from "@/lib/actions/verifications";
import { verificationExpiryDayOffset } from "@/lib/verification-dates";
import { cn } from "@/lib/utils";

type VerificationRow = {
  typeId: string;
  typeName: string;
  typeDescription: string | null;
  required: boolean;
  requiresExpiry: boolean;
  defaultValidityMonths: number | null;
  recordId: string | null;
  referenceNumber: string | null;
  issuedAt: string | null;
  expiresAt: string | null;
  documentKey: string | null;
  notes: string | null;
  status: "VALID" | "EXPIRING" | "EXPIRED" | "MISSING";
};

const VERIFICATION_TONES: Record<VerificationRow["status"], string> = {
  VALID: "bg-success/10 text-success-text",
  EXPIRING: "bg-warning/10 text-warning-text",
  EXPIRED: "bg-destructive/10 text-destructive-text",
  MISSING: "bg-muted text-muted-foreground",
};

function RecordForm({
  trainerId,
  row,
  onSaved,
  onClose,
}: {
  trainerId: string;
  row: VerificationRow;
  onSaved: () => void;
  onClose: () => void;
}) {
  const translate = useTranslations("Trainers.verifications");
  const translateCommon = useTranslations("Common");
  const [state, formAction, isPending] = useActionState<
    VerificationActionState,
    FormData
  >(saveTrainerVerificationAction, undefined);
  useActionFeedback(state);
  const saved = state !== undefined && "ok" in state && state.ok;
  const closeSheet = useSheetPendingClose(onClose, isPending);
  const isRenew =
    row.recordId !== null &&
    (row.status === "EXPIRED" || row.status === "EXPIRING");
  const submitLabel = !row.recordId
    ? translate("add")
    : isRenew
      ? translate("renew")
      : translate("save");

  useEffect(() => {
    if (saved) {
      onSaved();
    }
  }, [saved, onSaved]);

  return (
    <ActionForm action={formAction} className="flex flex-1 flex-col gap-4 px-4">
      <input type="hidden" name="trainerId" value={trainerId} />
      <input type="hidden" name="typeId" value={row.typeId} />
      <FormField label={translate("reference")} htmlFor={`ref-${row.typeId}`}>
        <Input
          id={`ref-${row.typeId}`}
          name="referenceNumber"
          dir="auto"
          maxLength={120}
          defaultValue={row.referenceNumber ?? ""}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={translate("issued")} htmlFor={`issued-${row.typeId}`}>
          <Input
            id={`issued-${row.typeId}`}
            name="issuedAt"
            type="date"
            defaultValue={row.issuedAt?.slice(0, 10) ?? ""}
          />
        </FormField>
        <FormField
          label={
            row.requiresExpiry
              ? translate("expires")
              : translate("expiresOptional")
          }
          htmlFor={`expires-${row.typeId}`}
        >
          <Input
            id={`expires-${row.typeId}`}
            name="expiresAt"
            type="date"
            defaultValue={row.expiresAt?.slice(0, 10) ?? ""}
          />
        </FormField>
      </div>
      <FormField
        label={translate("document")}
        htmlFor={`doc-${row.typeId}`}
        helpText={row.documentKey ? translate("documentHint") : undefined}
      >
        <Input
          id={`doc-${row.typeId}`}
          name="document"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          className="cursor-pointer"
        />
      </FormField>
      <FormField label={translate("notes")} htmlFor={`notes-${row.typeId}`}>
        <Textarea
          id={`notes-${row.typeId}`}
          name="notes"
          dir="auto"
          rows={2}
          defaultValue={row.notes ?? ""}
        />
      </FormField>
      {state && "error" in state ? (
        <p className="text-destructive-text text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {saved && state && "message" in state ? (
        <p className="text-success-text text-sm" role="status">
          {state.message}
        </p>
      ) : null}
      <SheetFooter className="px-0">
        {saved ? (
          <Button type="button" onClick={closeSheet}>
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {translate("done")}
          </Button>
        ) : (
          <SubmitButton
            type="submit"
            pending={isPending}
            disabled={isPending}
            icon={<Save aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("saving") : submitLabel}
          </SubmitButton>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={closeSheet}
          disabled={isPending}
        >
          <X aria-hidden="true" className="size-4" />
          {translateCommon("cancel")}
        </Button>
      </SheetFooter>
    </ActionForm>
  );
}

function RecordSheet({
  trainerId,
  row,
  onSaved,
}: {
  trainerId: string;
  row: VerificationRow;
  onSaved: () => void;
}) {
  const translate = useTranslations("Trainers.verifications");
  const { open, setOpen, close, onOpenChange, triggerRef } = useActionSheet();
  const isRenew =
    row.recordId !== null &&
    (row.status === "EXPIRED" || row.status === "EXPIRING");
  const triggerLabel = !row.recordId
    ? translate("add")
    : isRenew
      ? translate("renew")
      : translate("edit");

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        ref={triggerRef}
        onClick={() => setOpen(true)}
      >
        {isRenew ? (
          <RotateCcw aria-hidden="true" className="size-4" />
        ) : row.recordId ? (
          <Pencil aria-hidden="true" className="size-4" />
        ) : (
          <ClipboardCheck aria-hidden="true" className="size-4" />
        )}
        {triggerLabel}
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{row.typeName}</SheetTitle>
            <SheetDescription>
              {row.typeDescription ?? translate("defaultDescription")}
            </SheetDescription>
          </SheetHeader>
          <RecordForm
            key={`${open ? "open" : "closed"}:${row.typeId}`}
            trainerId={trainerId}
            row={row}
            onSaved={onSaved}
            onClose={close}
          />
        </SheetContent>
      </Sheet>
    </>
  );
}

function RemoveButton({
  verificationId,
  onRemoved,
}: {
  verificationId: string;
  onRemoved: () => void;
}) {
  const translate = useTranslations("Trainers.verifications");
  const translateCommon = useTranslations("Common");
  const [state, formAction, isPending] = useActionState<
    VerificationActionState,
    FormData
  >(deleteTrainerVerificationAction, undefined);
  useActionFeedback(state);
  useSheetPendingLock(isPending);
  const formId = `delete-verification-${verificationId}`;

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onRemoved();
    }
  }, [state, onRemoved]);

  return (
    <ActionForm id={formId} action={formAction}>
      <input type="hidden" name="verificationId" value={verificationId} />
      <ConfirmDialog
        title={translateCommon("removeConfirmTitle")}
        description={translateCommon("removeConfirmDescription")}
        confirmLabel={translate("remove")}
        formId={formId}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive-text"
          disabled={isPending}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          {translate("remove")}
        </Button>
      </ConfirmDialog>
    </ActionForm>
  );
}

export function TrainerVerifications({ trainerId }: { trainerId: string }) {
  const translate = useTranslations("Trainers.verifications");
  const formatter = useFormatter();
  const [rows, setRows] = useState<VerificationRow[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  function formatExpiryDate(value: string): string {
    return formatter.dateTime(new Date(value), {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  function relativeExpiryLabel(
    value: string,
    status: VerificationRow["status"],
  ): string {
    const offset = verificationExpiryDayOffset(new Date(value));
    if (offset > 0) return translate("expiresInDays", { days: offset });
    if (offset === 0) {
      return status === "EXPIRED"
        ? translate("expiredToday")
        : translate("expiresToday");
    }
    return translate("expiredDaysAgo", { days: Math.abs(offset) });
  }

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/trainers/${trainerId}/verifications`);
      if (!response.ok) throw new Error("Failed to load verifications");
      const data = (await response.json()) as { rows: VerificationRow[] };
      setRows(data.rows);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [trainerId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch(
          `/api/trainers/${trainerId}/verifications`,
        );
        if (!response.ok) throw new Error("Failed to load verifications");
        const data = (await response.json()) as { rows: VerificationRow[] };
        if (active) {
          setRows(data.rows);
          setLoadFailed(false);
        }
      } catch {
        if (active) setLoadFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [trainerId]);

  if (rows === null) {
    if (loadFailed) {
      return (
        <div className="flex flex-wrap items-center gap-3" role="alert">
          <p className="text-destructive-text text-sm">
            {translate("loadError")}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setRows(null);
              void load();
            }}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {translate("retry")}
          </Button>
        </div>
      );
    }
    return (
      <p className="text-muted-foreground text-sm">{translate("loading")}</p>
    );
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon="documents"
        title={translate("empty")}
        description=""
        compact
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {rows.map((row) => (
        <div
          key={row.typeId}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
        >
          <div className="flex min-w-0 flex-col">
            <span className="flex flex-wrap items-center gap-2 font-medium">
              <span dir="auto">{row.typeName}</span>
              <Badge
                variant="secondary"
                className={cn("text-xs", VERIFICATION_TONES[row.status])}
              >
                {translate(`status.${row.status}`)}
              </Badge>
              {row.required ? (
                <Badge variant="outline">{translate("required")}</Badge>
              ) : null}
            </span>
            <span className="text-muted-foreground text-xs">
              {row.referenceNumber
                ? row.referenceNumber
                : translate("noReference")}
              {row.expiresAt ? (
                <>
                  {" · "}
                  {translate("expiresOn", {
                    date: formatExpiryDate(row.expiresAt),
                  })}
                  {" · "}
                  <span
                    className={cn(
                      row.status === "EXPIRED" && "text-destructive-text",
                      row.status === "EXPIRING" && "text-warning-text",
                    )}
                  >
                    {relativeExpiryLabel(row.expiresAt, row.status)}
                  </span>
                </>
              ) : null}
              {row.documentKey && row.recordId ? (
                <a
                  href={`/api/trainers/${trainerId}/verifications/${row.recordId}/document`}
                  aria-label={`${translate("downloadDocument")} — ${row.typeName}`}
                  className="text-primary-text ms-2 inline-flex items-center gap-1 hover:underline"
                >
                  <Download aria-hidden="true" className="size-3.5" />
                  {translate("downloadDocument")}
                </a>
              ) : null}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <RecordSheet trainerId={trainerId} row={row} onSaved={load} />
            {row.recordId ? (
              <RemoveButton verificationId={row.recordId} onRemoved={load} />
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
