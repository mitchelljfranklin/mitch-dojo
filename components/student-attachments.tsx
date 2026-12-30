"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Paperclip, Trash2, Upload } from "lucide-react";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { SectionCard } from "@/components/section-card";
import { SubmitButton } from "@/components/ui/submit-button";
import { Input } from "@/components/ui/input";
import {
  addAttachmentAction,
  deleteAttachmentAction,
} from "@/lib/actions/students";
import { useActionFeedback } from "@/hooks/use-action-feedback";

export type StudentAttachmentView = {
  id: string;
  displayName: string;
  fileName: string;
  sizeBytes: number;
  createdAt: Date | string;
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StudentAttachments({
  studentId,
  attachments,
}: {
  studentId: string;
  attachments: StudentAttachmentView[];
}) {
  const translate = useTranslations("Students.attachments");
  const translateCommon = useTranslations("Common");
  const formatter = useFormatter();
  const [state, formAction, isPending] = useActionState(
    addAttachmentAction,
    undefined,
  );
  useActionFeedback(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <SectionCard title={translate("title")}>
      <div className="flex flex-col gap-4">
        {attachments.length > 0 ? (
          <div className="border-border/60 flex flex-col divide-y rounded-lg border">
            {attachments.map((attachment) => (
              <div
                key={attachment.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3"
              >
                <div className="flex min-w-0 flex-col">
                  <a
                    href={`/api/attachments/${attachment.id}?studentId=${encodeURIComponent(studentId)}`}
                    className="focus-visible:ring-ring/50 inline-flex items-center gap-1.5 truncate text-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <Paperclip
                      aria-hidden="true"
                      className="text-muted-foreground size-3.5 shrink-0"
                    />
                    <span dir="auto">{attachment.displayName}</span>
                  </a>
                  <span className="text-muted-foreground text-xs">
                    {formatSize(attachment.sizeBytes)} ·{" "}
                    {formatter.dateTime(new Date(attachment.createdAt), {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
                <form
                  id={`delete-attachment-${attachment.id}`}
                  action={deleteAttachmentAction}
                >
                  <input
                    type="hidden"
                    name="attachmentId"
                    value={attachment.id}
                  />
                  <input type="hidden" name="studentId" value={studentId} />
                  <ConfirmDialog
                    title={translateCommon("removeConfirmTitle")}
                    description={translateCommon("removeConfirmDescription")}
                    confirmLabel={translate("remove")}
                    formId={`delete-attachment-${attachment.id}`}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive-text"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      {translate("remove")}
                    </Button>
                  </ConfirmDialog>
                </form>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{translate("none")}</p>
        )}

        <ActionForm
          ref={formRef}
          action={formAction}
          className="flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="studentId" value={studentId} />
          <FormField label={translate("addFile")} htmlFor="attachment-file">
            <Input
              id="attachment-file"
              name="file"
              type="file"
              required
              className="cursor-pointer"
            />
          </FormField>
          <FormField
            label={translate("displayName")}
            htmlFor="attachment-display-name"
          >
            <Input
              id="attachment-display-name"
              name="displayName"
              placeholder={translate("optional")}
              className="w-48"
            />
          </FormField>
          <SubmitButton
            pending={isPending}
            type="submit"
            size="sm"
            disabled={isPending}
            icon={<Upload aria-hidden="true" className="size-4" />}
          >
            {isPending ? translate("uploading") : translate("upload")}
          </SubmitButton>
        </ActionForm>
        {state && !state.ok ? (
          <p className="text-destructive-text text-sm" role="alert">
            {state.message}
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
