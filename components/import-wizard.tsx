"use client";

import {
  startTransition,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";

import { InfoCallout } from "@/components/info-callout";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableFrame } from "@/components/data-table-shell";
import { cn } from "@/lib/utils";
import type {
  ImportCommitState,
  ImportKind,
  ImportPreviewState,
} from "@/lib/imports/review";

type ImportWizardProps = {
  previewAction: (
    state: ImportPreviewState,
    formData: FormData,
  ) => Promise<ImportPreviewState>;
  commitAction: (
    state: ImportCommitState,
    formData: FormData,
  ) => Promise<ImportCommitState>;
  sampleCsv: { filename: string; content: string };
  otherImports: ImportKind[];
  extraFields?: ReactNode;
  resultMessage?: string;
};

function collectFormData(file: File, fieldsRoot: HTMLElement | null): FormData {
  const data = new FormData();
  data.append("file", file);
  if (fieldsRoot) {
    fieldsRoot
      .querySelectorAll<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >("[name]")
      .forEach((field) => {
        if (field.name === "file" || !field.name) return;
        data.append(field.name, field.value);
      });
  }
  return data;
}

export function ImportWizard({
  previewAction,
  commitAction,
  sampleCsv,
  otherImports,
  extraFields,
}: ImportWizardProps) {
  const translate = useTranslations("Common.import");
  const [stage, setStage] = useState<"upload" | "preview" | "result">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const stageHeadingRef = useRef<HTMLHeadingElement>(null);
  const previousStageRef = useRef(stage);

  useEffect(() => {
    if (previousStageRef.current === stage) return;
    previousStageRef.current = stage;
    stageHeadingRef.current?.focus();
  }, [stage]);

  const [previewState, setPreviewState] =
    useState<ImportPreviewState>(undefined);
  const [commitState, setCommitState] = useState<ImportCommitState>(undefined);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);

  const startPreview = () => {
    if (!file) {
      setLocalError(translate("fileRequired"));
      return;
    }
    setLocalError(null);
    setCommitState(undefined);
    setIsPreviewing(true);
    startTransition(async () => {
      try {
        const result = await previewAction(
          previewState,
          collectFormData(file, fieldsRef.current),
        );
        setPreviewState(result);
        if (result?.ok) setStage("preview");
      } catch {
        setLocalError(translate("previewFailed"));
      } finally {
        setIsPreviewing(false);
      }
    });
  };

  const confirmImport = () => {
    if (!file) return;
    setIsCommitting(true);
    startTransition(async () => {
      try {
        const result = await commitAction(
          commitState,
          collectFormData(file, fieldsRef.current),
        );
        setCommitState(result);
        if (result?.ok) setStage("result");
      } catch {
        setCommitState({ ok: false, error: translate("importFailed") });
      } finally {
        setIsCommitting(false);
      }
    });
  };

  const reset = () => {
    setFile(null);
    setLocalError(null);
    setPreviewState(undefined);
    setCommitState(undefined);
    setStage("upload");
    setFileInputKey((key) => key + 1);
  };

  const preview = previewState?.ok ? previewState.preview : null;
  const summary = commitState?.ok ? commitState.summary : null;
  const stepIndex = stage === "upload" ? 0 : stage === "preview" ? 1 : 2;
  const steps = [
    translate("stepUpload"),
    translate("stepPreview"),
    translate("stepResults"),
  ];
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(
    sampleCsv.content,
  )}`;

  return (
    <div className="flex flex-col gap-4">
      <ol
        aria-label={translate("stepsAria")}
        className="flex flex-wrap items-center gap-2 text-xs"
      >
        {steps.map((label, index) => (
          <li
            key={label}
            aria-current={index === stepIndex ? "step" : undefined}
            className="flex items-center gap-2"
          >
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium",
                index === stepIndex
                  ? "border-primary bg-primary/10 text-primary-text"
                  : index < stepIndex
                    ? "border-success/30 bg-success/10 text-success-text"
                    : "text-muted-foreground",
              )}
            >
              {index < stepIndex ? (
                <CheckCircle2 aria-hidden="true" className="size-3.5" />
              ) : null}
              {label}
            </span>
            {index < steps.length - 1 ? (
              <ArrowRight
                aria-hidden="true"
                className="text-muted-foreground size-3.5 rtl:rotate-180"
              />
            ) : null}
          </li>
        ))}
      </ol>

      {extraFields && stage !== "result" ? (
        <fieldset
          ref={fieldsRef}
          disabled={stage === "preview"}
          className="m-0 max-w-sm min-w-0 border-0 p-0"
        >
          {extraFields}
        </fieldset>
      ) : null}

      {stage === "upload" ? (
        <div className="flex flex-col gap-3">
          <h2 ref={stageHeadingRef} tabIndex={-1} className="sr-only">
            {translate("stepUpload")}
          </h2>
          <FormField label={translate("uploadTitle")} htmlFor="import-file">
            {(controlProps) => (
              <div className="rounded-xl border border-dashed p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <FileSpreadsheet
                    aria-hidden="true"
                    className="text-muted-foreground size-5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {translate("uploadHint")}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {translate("uploadMeta")}
                    </p>
                  </div>
                </div>
                <Input
                  key={fileInputKey}
                  {...controlProps}
                  name="file"
                  type="file"
                  accept=".csv,text/csv"
                  className="mt-3 cursor-pointer"
                  onChange={(event) => {
                    setFile(event.target.files?.[0] ?? null);
                    setLocalError(null);
                  }}
                />
                {file ? (
                  <p className="text-muted-foreground mt-2 flex items-center gap-2 text-xs">
                    <span className="truncate">{file.name}</span>
                    <button
                      type="button"
                      className="text-destructive-text inline-flex items-center gap-1"
                      onClick={() => {
                        setFile(null);
                        setFileInputKey((key) => key + 1);
                      }}
                    >
                      <X aria-hidden="true" className="size-3.5" />
                      {translate("removeFile")}
                    </button>
                  </p>
                ) : null}
              </div>
            )}
          </FormField>
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton
              type="button"
              pending={isPreviewing}
              disabled={isPreviewing}
              onClick={startPreview}
              icon={<Upload aria-hidden="true" className="size-4" />}
            >
              {isPreviewing
                ? translate("validating")
                : translate("checkPreview")}
            </SubmitButton>
            <a
              href={templateHref}
              download={sampleCsv.filename}
              className={buttonVariants({ variant: "outline" })}
            >
              <Download aria-hidden="true" className="size-4" />
              {translate("downloadTemplate")}
            </a>
          </div>
          {localError ? (
            <p className="text-destructive-text text-sm" role="alert">
              {localError}
            </p>
          ) : null}
          {previewState && !previewState.ok ? (
            <p className="text-destructive-text text-sm" role="alert">
              {previewState.error}
            </p>
          ) : null}
          {commitState && !commitState.ok ? (
            <p className="text-destructive-text text-sm" role="alert">
              {commitState.error}
            </p>
          ) : null}
        </div>
      ) : null}

      {stage === "preview" && preview ? (
        <div className="flex flex-col gap-3">
          <h2
            ref={stageHeadingRef}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            {translate("previewTitle")}
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border p-3 text-center">
              <p className="text-muted-foreground text-xs">
                {translate("rows")}
              </p>
              <p className="text-lg font-semibold tabular-nums">
                {preview.total}
              </p>
            </div>
            <div className="rounded-xl border p-3 text-center">
              <p className="text-muted-foreground text-xs">
                {translate("valid")}
              </p>
              <p className="text-success-text text-lg font-semibold tabular-nums">
                {preview.valid}
              </p>
            </div>
            <div className="rounded-xl border p-3 text-center">
              <p className="text-muted-foreground text-xs">
                {translate("errors")}
              </p>
              <p className="text-destructive-text text-lg font-semibold tabular-nums">
                {preview.errors}
              </p>
            </div>
            <div className="rounded-xl border p-3 text-center">
              <p className="text-muted-foreground text-xs">
                {translate("duplicates")}
              </p>
              <p className="text-warning-text text-lg font-semibold tabular-nums">
                {preview.duplicates}
              </p>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto rounded-xl border">
            <TableFrame embedded>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">{translate("row")}</TableHead>
                    <TableHead>{translate("item")}</TableHead>
                    <TableHead>{translate("result")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((row) => (
                    <TableRow key={row.rowNumber}>
                      <TableCell className="tabular-nums">
                        {row.rowNumber}
                      </TableCell>
                      <TableCell className="text-sm" dir="auto">
                        {row.label}
                      </TableCell>
                      <TableCell className="text-sm">
                        <Badge
                          variant="secondary"
                          className={cn(
                            "text-xs",
                            row.status === "valid" &&
                              "bg-success/10 text-success-text",
                            row.status === "error" &&
                              "bg-destructive/10 text-destructive-text",
                            row.status === "duplicate" &&
                              "bg-warning/10 text-warning-text",
                          )}
                        >
                          {translate(
                            row.status === "valid"
                              ? "validStatus"
                              : row.status === "error"
                                ? "errorStatus"
                                : "duplicateStatus",
                          )}
                        </Badge>
                        {row.messages.length > 0 ? (
                          <p
                            className={cn(
                              "mt-1 text-xs",
                              row.status === "duplicate"
                                ? "text-warning-text"
                                : "text-destructive-text",
                            )}
                          >
                            {row.messages.join(" ")}
                          </p>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableFrame>
          </div>
          {preview.truncated ? (
            <p className="text-muted-foreground text-xs">
              {translate("truncated", { shown: preview.rows.length })}
            </p>
          ) : null}
          {!preview || preview.valid === 0 ? (
            <InfoCallout tone="warning">
              {translate("previewNoValid")}
            </InfoCallout>
          ) : (
            <p className="text-muted-foreground text-sm">
              {translate("willImport", {
                valid: preview.valid,
                errors: preview.errors,
                duplicates: preview.duplicates,
              })}
            </p>
          )}
          {commitState && !commitState.ok ? (
            <p className="text-destructive-text text-sm" role="alert">
              {commitState.error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isCommitting}
              onClick={() => {
                setLocalError(null);
                setCommitState(undefined);
                setStage("upload");
              }}
            >
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              {translate("back")}
            </Button>
            <SubmitButton
              type="button"
              pending={isCommitting}
              disabled={isCommitting || preview.valid === 0}
              onClick={confirmImport}
              icon={<Upload aria-hidden="true" className="size-4" />}
            >
              {isCommitting
                ? translate("importing")
                : translate("confirm", { count: preview.valid })}
            </SubmitButton>
          </div>
        </div>
      ) : null}

      {stage === "result" && summary ? (
        <div className="flex flex-col gap-3" aria-live="polite">
          <h2 ref={stageHeadingRef} tabIndex={-1} className="sr-only">
            {translate("resultTitle")}
          </h2>
          <InfoCallout
            tone="info"
            title={translate("resultTitle")}
            icon={<CheckCircle2 className="size-4" />}
          >
            {commitState?.ok ? commitState.message : ""}
          </InfoCallout>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border p-3 text-center">
              <p className="text-muted-foreground text-xs">
                {translate("created")}
              </p>
              <p className="text-success-text text-lg font-semibold tabular-nums">
                {summary.created}
              </p>
            </div>
            {summary.skipped === summary.duplicates ? (
              <div className="rounded-xl border p-3 text-center">
                <p className="text-muted-foreground text-xs">
                  {translate("skippedDuplicates")}
                </p>
                <p className="text-lg font-semibold tabular-nums">
                  {summary.skipped}
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-xl border p-3 text-center">
                  <p className="text-muted-foreground text-xs">
                    {translate("skipped")}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {summary.skipped}
                  </p>
                </div>
                <div className="rounded-xl border p-3 text-center">
                  <p className="text-muted-foreground text-xs">
                    {translate("duplicates")}
                  </p>
                  <p className="text-lg font-semibold tabular-nums">
                    {summary.duplicates}
                  </p>
                </div>
              </>
            )}
            <div className="rounded-xl border p-3 text-center">
              <p className="text-muted-foreground text-xs">
                {translate("failed")}
              </p>
              <p className="text-destructive-text text-lg font-semibold tabular-nums">
                {summary.failed}
              </p>
            </div>
          </div>
          {summary.errors.length > 0 ? (
            <div className="rounded-xl border p-3 text-sm">
              <p className="mb-1 font-medium">{translate("firstErrors")}</p>
              <ul className="text-destructive-text list-disc space-y-1 ps-5 text-xs">
                {summary.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={reset}>
              <Upload aria-hidden="true" className="size-4" />
              {translate("importAnother")}
            </Button>
          </div>
        </div>
      ) : null}

      {otherImports.length > 0 ? (
        <div className="border-t pt-3">
          <p className="text-muted-foreground mb-2 text-xs font-medium uppercase">
            {translate("otherImports")}
          </p>
          <div className="flex flex-wrap gap-2">
            {otherImports.map((kind) => (
              <a
                key={kind}
                href={IMPORT_HREFS[kind]}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {translate(`links.${kind}`)}
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const IMPORT_HREFS: Record<ImportKind, string> = {
  students: "/students/import",
  attendance: "/attendance/import",
  belts: "/belts/import",
  memberships: "/memberships/import",
};
