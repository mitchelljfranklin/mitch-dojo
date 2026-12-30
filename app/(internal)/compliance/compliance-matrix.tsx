"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Send, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { RecordSignatureSheet } from "@/components/record-signature-sheet";
import {
  sendAgreementRemindersAction,
  type AgreementReminderState,
} from "@/lib/actions/agreements";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { cn } from "@/lib/utils";
import { pruneSelection, toggleSelection } from "@/lib/selection";
import type { StudentStatus } from "@/lib/schemas/student";

export type ComplianceMatrixViewDocument = {
  id: string;
  title: string;
  version: number;
};

export type ComplianceMatrixViewCell = {
  documentId: string;
  state: "signed" | "re_sign" | "unsigned";
  activeVersion: number;
  signedVersion: number | null;
  signedAt: string | null;
  signedByName: string | null;
  method: "PORTAL" | "STAFF" | null;
};

export type ComplianceMatrixViewRow = {
  studentId: string;
  firstName: string;
  lastName: string;
  status: StudentStatus;
  guardianName: string | null;
  isMinor: boolean;
  primaryLocationName: string | null;
  locationCount: number;
  cells: ComplianceMatrixViewCell[];
  signedCount: number;
  total: number;
  reSignCount: number;
  unsignedCount: number;
  fullyCompliant: boolean;
};

const STATUS_CLASSES: Record<StudentStatus, string> = {
  TRIAL: "bg-info/10 text-info-text",
  ACTIVE: "bg-success/10 text-success-text",
  INACTIVE: "bg-muted text-muted-foreground",
  ALUMNI: "bg-secondary text-secondary-foreground",
};

const CELL_CLASSES: Record<ComplianceMatrixViewCell["state"], string> = {
  signed: "bg-success/10 text-success-text",
  re_sign: "bg-warning/10 text-warning-text",
  unsigned: "bg-destructive/10 text-destructive-text",
};

type ComplianceMatrixProps = {
  documents: ComplianceMatrixViewDocument[];
  rows: ComplianceMatrixViewRow[];
  canEdit: boolean;
};

export function ComplianceMatrix({
  documents,
  rows,
  canEdit,
}: ComplianceMatrixProps) {
  const translate = useTranslations("Compliance");
  const translateStudents = useTranslations("Students");
  const formatter = useFormatter();
  const selectableIds = rows
    .filter((row) => row.reSignCount + row.unsignedCount > 0)
    .map((row) => row.studentId);
  const selectableKey = selectableIds.join("\u0000");
  const [selectedState, setSelectedState] = useState<Set<string>>(new Set());
  const [selectionKey, setSelectionKey] = useState(selectableKey);
  const [reminderState, reminderAction, reminderPending] = useActionState<
    AgreementReminderState,
    FormData
  >(sendAgreementRemindersAction, undefined);
  useActionFeedback(reminderState);
  const [clearedState, setClearedState] =
    useState<AgreementReminderState>(undefined);
  if (reminderState?.ok && reminderState !== clearedState) {
    setClearedState(reminderState);
    setSelectedState(new Set());
  }
  if (selectionKey !== selectableKey) {
    setSelectionKey(selectableKey);
    setSelectedState((previous) => {
      const pruned = pruneSelection(previous, selectableIds);
      return pruned.size === previous.size ? previous : pruned;
    });
  }
  const selectedIds = pruneSelection(selectedState, selectableIds);
  const allSelected =
    selectableIds.length > 0 &&
    selectableIds.every((id) => selectedIds.has(id));
  const someSelected = selectedIds.size > 0 && !allSelected;
  const selectedCount = selectedIds.size;

  function toggleAll() {
    if (allSelected) {
      setSelectedState(new Set());
    } else {
      setSelectedState(new Set(selectableIds));
    }
  }

  function toggleOne(studentId: string) {
    setSelectedState((current) =>
      toggleSelection(
        current,
        selectableIds,
        studentId,
        !current.has(studentId),
      ),
    );
  }

  function formatSignedDate(value: string): string {
    return formatter.dateTime(new Date(value), {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function cellLabel(cell: ComplianceMatrixViewCell): string {
    if (cell.state === "signed") {
      return translate("matrix.cellSigned", { version: cell.activeVersion });
    }
    if (cell.state === "re_sign") {
      return translate("matrix.cellReSign", {
        signed: cell.signedVersion ?? "?",
        active: cell.activeVersion,
      });
    }
    return translate("matrix.cellUnsigned", { version: cell.activeVersion });
  }

  function cellTitle(cell: ComplianceMatrixViewCell): string {
    if (cell.state === "unsigned" || !cell.signedAt) {
      return translate("matrix.unsignedTitle", {
        version: cell.activeVersion,
      });
    }
    return translate("matrix.signedTitle", {
      name: cell.signedByName ?? "",
      date: formatSignedDate(cell.signedAt),
      version: cell.signedVersion ?? cell.activeVersion,
      active: cell.activeVersion,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {canEdit && selectedCount > 0 ? (
        <div className="border-primary/40 bg-primary/5 flex flex-wrap items-center gap-3 rounded-lg border p-3">
          <span className="text-sm font-medium">
            {translate("remind.selected", { count: selectedCount })}
          </span>
          <form
            action={reminderAction}
            className="flex flex-wrap items-center gap-2"
          >
            {Array.from(selectedIds).map((studentId) => (
              <input
                key={studentId}
                type="hidden"
                name="studentIds"
                value={studentId}
              />
            ))}
            <SubmitButton
              type="submit"
              size="sm"
              pending={reminderPending}
              disabled={reminderPending}
              icon={<Send aria-hidden="true" className="size-4" />}
            >
              {reminderPending
                ? translate("remind.sending")
                : translate("remind.button")}
            </SubmitButton>
          </form>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setSelectedState(new Set())}
          >
            <X aria-hidden="true" className="size-4" />
            {translate("remind.clear")}
          </Button>
        </div>
      ) : null}

      <TableFrame embedded className="max-h-[70vh] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              {canEdit ? (
                <TableHead className="bg-card sticky top-0 z-10 w-10">
                  <Checkbox
                    aria-label={translate("matrix.selectAll")}
                    checked={
                      allSelected
                        ? true
                        : someSelected
                          ? "indeterminate"
                          : false
                    }
                    disabled={selectableIds.length === 0}
                    onCheckedChange={toggleAll}
                  />
                </TableHead>
              ) : null}
              <TableHead className="bg-card sticky top-0 z-10 min-w-56">
                {translate("matrix.student")}
              </TableHead>
              {documents.map((document) => (
                <TableHead
                  key={document.id}
                  className="bg-card sticky top-0 z-10 min-w-44"
                >
                  <span className="flex flex-col gap-0.5">
                    <span dir="auto">{document.title}</span>
                    <span className="text-muted-foreground font-normal">
                      {translate("matrix.version", {
                        version: document.version,
                      })}
                    </span>
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const name = `${row.firstName} ${row.lastName}`;
              const hasOutstanding = row.reSignCount + row.unsignedCount > 0;
              return (
                <TableRow key={row.studentId}>
                  {canEdit ? (
                    <TableCell className="align-top">
                      {hasOutstanding ? (
                        <Checkbox
                          aria-label={translate("matrix.select", { name })}
                          checked={selectedIds.has(row.studentId)}
                          onCheckedChange={() => toggleOne(row.studentId)}
                        />
                      ) : null}
                    </TableCell>
                  ) : null}
                  <TableCell className="align-top">
                    <div className="flex min-w-0 flex-col gap-1">
                      <Link
                        href={`/students/${row.studentId}?tab=agreements`}
                        className="focus-visible:ring-ring/50 font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
                        dir="auto"
                      >
                        {row.lastName}, {row.firstName}
                      </Link>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className={cn("text-xs", STATUS_CLASSES[row.status])}
                        >
                          {translateStudents(`status.${row.status}`)}
                        </Badge>
                        {row.isMinor ? (
                          <Badge variant="outline" className="text-xs">
                            {translate("matrix.minor")}
                          </Badge>
                        ) : null}
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {translate("matrix.progress", {
                            signed: row.signedCount,
                            total: row.total,
                          })}
                        </span>
                      </div>
                      {row.guardianName ? (
                        <span
                          className="text-muted-foreground text-xs"
                          dir="auto"
                        >
                          {translate("matrix.guardian", {
                            name: row.guardianName,
                          })}
                        </span>
                      ) : null}
                      <span
                        className="text-muted-foreground text-xs"
                        dir="auto"
                      >
                        {row.primaryLocationName
                          ? row.locationCount > 1
                            ? `${row.primaryLocationName} ${translate(
                                "matrix.moreLocations",
                                {
                                  count: row.locationCount - 1,
                                },
                              )}`
                            : row.primaryLocationName
                          : translate("matrix.noLocation")}
                      </span>
                    </div>
                  </TableCell>
                  {documents.map((document) => {
                    const cell = row.cells.find(
                      (item) => item.documentId === document.id,
                    );
                    if (!cell) {
                      return (
                        <TableCell
                          key={document.id}
                          className="align-top text-xs"
                        >
                          —
                        </TableCell>
                      );
                    }
                    const canRecord = canEdit && cell.state !== "signed";
                    return (
                      <TableCell key={document.id} className="align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="secondary"
                            className={cn("text-xs", CELL_CLASSES[cell.state])}
                            title={cellTitle(cell)}
                          >
                            {cellLabel(cell)}
                          </Badge>
                          {canRecord ? (
                            <RecordSignatureSheet
                              studentId={row.studentId}
                              documentId={document.id}
                              documentLabel={document.title}
                              activeVersion={cell.activeVersion}
                              compact
                              triggerAriaLabel={translate("matrix.recordAria", {
                                document: document.title,
                                name,
                              })}
                            />
                          ) : null}
                        </div>
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableFrame>
    </div>
  );
}
