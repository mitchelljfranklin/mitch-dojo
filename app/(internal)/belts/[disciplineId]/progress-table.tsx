"use client";

import { ActionForm } from "@/components/action-form";
import { localCalendarDateIso } from "@/lib/calendar-date";

import { useCallback, useMemo, useState, useActionState } from "react";
import { useTranslations } from "next-intl";
import { Award, CalendarPlus, Check, RotateCcw, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableFrame } from "@/components/data-table-shell";
import { SectionCard } from "@/components/section-card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/empty-state";
import { InfoCallout } from "@/components/info-callout";
import { FilterBar, FilterField } from "@/components/filter-bar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  recordPromotionAction,
  type BeltActionState,
} from "@/lib/actions/belts";
import {
  addStudentToGradingAction,
  type GradingActionState,
} from "@/lib/actions/gradings";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useSheetPendingClose } from "@/hooks/use-sheet-pending";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import type { BeltRangeView } from "./belt-ladder-manager";
import type { ProgressRow } from "@/lib/db/belts";

type ProgressTableProps = {
  disciplineId: string;
  belts: BeltRangeView[];
  rows: ProgressRow[];
  canEdit: boolean;
  openEvents: { id: string; name: string }[];
};

function AddToGradingForm({
  student,
  events,
}: {
  student: ProgressRow;
  events: { id: string; name: string }[];
}) {
  const translate = useTranslations("Belts.gradings.addToGrading");
  const [state, formAction, isPending] = useActionState<
    GradingActionState,
    FormData
  >(addStudentToGradingAction, undefined);
  useActionFeedback(state);

  if (events.length === 0) return null;
  return (
    <ActionForm
      action={formAction}
      className="flex flex-wrap items-center gap-1"
    >
      <input type="hidden" name="studentId" value={student.studentId} />
      {events.length > 1 ? (
        <select
          name="eventId"
          aria-label={translate("eventAria", { name: student.name })}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-md border px-2 text-xs outline-none focus-visible:ring-2"
        >
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.name}
            </option>
          ))}
        </select>
      ) : (
        <input type="hidden" name="eventId" value={events[0]!.id} />
      )}
      <SubmitButton
        type="submit"
        size="sm"
        variant="outline"
        pending={isPending}
        disabled={isPending}
        icon={<CalendarPlus aria-hidden="true" className="size-4" />}
      >
        {translate("button")}
      </SubmitButton>
      {state && "error" in state ? (
        <span role="alert" className="text-destructive-text w-full text-xs">
          {state.error}
        </span>
      ) : null}
    </ActionForm>
  );
}

const initialState: BeltActionState = undefined;

const selectClassName =
  "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 text-sm focus-visible:ring-[3px] focus-visible:outline-none";

function BeltChip({
  name,
  colorHex,
}: {
  name: string;
  colorHex: string | null;
}) {
  return (
    <span className="bg-card border-border/60 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium">
      {colorHex ? (
        <span
          aria-hidden="true"
          className="border-border size-3 shrink-0 rounded-full border"
          style={{ backgroundColor: colorHex }}
        />
      ) : null}
      {name}
    </span>
  );
}

function defaultBeltIdFor(
  student: ProgressRow,
  belts: BeltRangeView[],
): string {
  const next = belts.find((belt) => belt.name === student.nextBeltName);
  return next?.id ?? belts[0]?.id ?? "";
}

const PROGRESS_FILTER_DEFAULTS: {
  query: string;
  belt: string;
  eligibility: string;
} = { query: "", belt: "ALL", eligibility: "ALL" };

export function ProgressTable({
  disciplineId,
  belts,
  rows,
  canEdit,
  openEvents,
}: ProgressTableProps) {
  const translate = useTranslations("Belts.progress");
  const [promoting, setPromoting] = useState<ProgressRow | null>(null);
  const [defaultBeltId, setDefaultBeltId] = useState("");
  const { rememberTrigger, restoreFocus } = useSheetTriggerFocus();
  const closePromotion = useCallback(() => {
    setPromoting(null);
    restoreFocus();
  }, [restoreFocus]);
  const normalizeFilters = useCallback(
    (filters: typeof PROGRESS_FILTER_DEFAULTS) => {
      const belt =
        filters.belt === "ALL" ||
        filters.belt === "UNRANKED" ||
        belts.some((entry) => entry.id === filters.belt)
          ? filters.belt
          : "ALL";
      const eligibility =
        filters.eligibility === "ALL" ||
        filters.eligibility === "ELIGIBLE" ||
        filters.eligibility === "NEEDS"
          ? filters.eligibility
          : "ALL";
      if (belt === filters.belt && eligibility === filters.eligibility) {
        return filters;
      }
      return { ...filters, belt, eligibility };
    },
    [belts],
  );
  const { values, setFilter, clearFilters } = useUrlFilters(
    PROGRESS_FILTER_DEFAULTS,
    { debounceMs: 250, normalize: normalizeFilters },
  );
  const query = values.query;
  const beltFilter = values.belt;
  const eligibilityFilter = values.eligibility;

  const filteredRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (term && !row.name.toLowerCase().includes(term)) return false;
      if (beltFilter === "UNRANKED") {
        if (row.currentBeltName) return false;
      } else if (beltFilter !== "ALL") {
        if (
          row.currentBeltName !==
          belts.find((belt) => belt.id === beltFilter)?.name
        )
          return false;
      }
      if (eligibilityFilter === "ELIGIBLE") {
        if (!row.isEligible) return false;
      } else if (eligibilityFilter === "NEEDS") {
        if (row.isEligible || row.requiredTrainings === null) return false;
      }
      return true;
    });
  }, [rows, belts, query, beltFilter, eligibilityFilter]);

  const filtersActive =
    query.trim().length > 0 ||
    beltFilter !== "ALL" ||
    eligibilityFilter !== "ALL";

  return (
    <SectionCard
      title={translate("title")}
      description={translate("description")}
    >
      {rows.length === 0 ? (
        <EmptyState
          icon="students"
          compact
          title={translate("title")}
          description={translate("empty")}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <InfoCallout tone="info">{translate("cumulativeRule")}</InfoCallout>
          <FilterBar embedded>
            <FilterField
              label={translate("searchAria")}
              htmlFor="progress-search"
            >
              <Input
                id="progress-search"
                placeholder={translate("searchPlaceholder")}
                value={query}
                onChange={(event) => setFilter("query", event.target.value)}
                className="h-9 w-52"
              />
            </FilterField>
            <FilterField label={translate("beltAria")} htmlFor="progress-belt">
              <select
                id="progress-belt"
                value={beltFilter}
                onChange={(event) => setFilter("belt", event.target.value)}
                className={selectClassName}
              >
                <option value="ALL">{translate("allBelts")}</option>
                <option value="UNRANKED">{translate("unranked")}</option>
                {belts.map((belt) => (
                  <option key={belt.id} value={belt.id}>
                    {belt.name}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField
              label={translate("eligibilityAria")}
              htmlFor="progress-eligibility"
            >
              <select
                id="progress-eligibility"
                value={eligibilityFilter}
                onChange={(event) =>
                  setFilter("eligibility", event.target.value)
                }
                className={selectClassName}
              >
                <option value="ALL">{translate("allStudents")}</option>
                <option value="ELIGIBLE">{translate("eligible")}</option>
                <option value="NEEDS">{translate("needs")}</option>
              </select>
            </FilterField>
            {filtersActive ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                {translate("clear")}
              </Button>
            ) : null}
          </FilterBar>

          {filteredRows.length === 0 ? (
            <EmptyState
              icon="students"
              compact
              title={translate("none")}
              description=""
            />
          ) : (
            <>
              {filtersActive && filteredRows.length < rows.length ? (
                <p className="text-muted-foreground text-xs tabular-nums">
                  {translate("showing", {
                    filtered: filteredRows.length,
                    total: rows.length,
                  })}
                </p>
              ) : null}
              <TableFrame embedded>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="bg-card sticky start-0 z-10">
                        {translate("columns.student")}
                      </TableHead>
                      <TableHead>{translate("columns.currentBelt")}</TableHead>
                      <TableHead className="text-end">
                        {translate("columns.trainings")}
                      </TableHead>
                      <TableHead>{translate("columns.nextBelt")}</TableHead>
                      <TableHead>{translate("columns.status")}</TableHead>
                      <TableHead className="text-end">
                        {translate("columns.actions")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRows.map((row) => (
                      <TableRow key={row.studentId}>
                        <TableCell className="bg-card sticky start-0 z-10">
                          <div className="flex min-w-32 flex-col">
                            <span
                              className="truncate text-sm font-medium"
                              dir="auto"
                            >
                              {row.name}
                            </span>
                            {row.currentBeltName ? null : (
                              <span className="text-muted-foreground text-xs">
                                {translate("noBelt")}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.currentBeltName ? (
                            <BeltChip
                              name={row.currentBeltName}
                              colorHex={row.currentBeltColor}
                            />
                          ) : (
                            <Badge variant="outline" className="text-xs">
                              {translate("unranked")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-end tabular-nums">
                          {row.trainingsTotal}
                        </TableCell>
                        <TableCell>
                          {row.nextBeltName ? (
                            <BeltChip
                              name={row.nextBeltName}
                              colorHex={row.nextBeltColor}
                            />
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {row.nextBeltName &&
                          row.requiredTrainings !== null ? (
                            row.isEligible ? (
                              <Badge
                                variant="secondary"
                                className="bg-success/10 text-success-text text-xs"
                              >
                                {translate("eligibleBadge", {
                                  belt: row.nextBeltName,
                                })}
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-xs tabular-nums"
                              >
                                {translate("progressBadge", {
                                  belt: row.nextBeltName,
                                  current: row.trainingsTotal,
                                  required: row.requiredTrainings,
                                })}
                              </Badge>
                            )
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {canEdit && row.isEligible ? (
                              <AddToGradingForm
                                student={row}
                                events={openEvents}
                              />
                            ) : null}
                            {canEdit ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={(event) => {
                                  rememberTrigger(event.currentTarget);
                                  setPromoting(row);
                                  setDefaultBeltId(
                                    defaultBeltIdFor(row, belts),
                                  );
                                }}
                              >
                                <Award aria-hidden="true" className="size-4" />
                                {translate("promote")}
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableFrame>
            </>
          )}
        </div>
      )}

      <Sheet
        open={promoting !== null}
        onOpenChange={(open) => {
          if (!open) closePromotion();
        }}
      >
        {promoting ? (
          // Keyed per opening so each promotion starts with fresh action
          // state and the belt picker re-initialises from the mount-time
          // default.
          <PromotionSheet
            key={`${promoting.studentId}-${defaultBeltId}`}
            disciplineId={disciplineId}
            belts={belts}
            student={promoting}
            defaultBeltId={defaultBeltId}
            onClose={closePromotion}
          />
        ) : null}
      </Sheet>
    </SectionCard>
  );
}

function PromotionSheet({
  disciplineId,
  belts,
  student,
  defaultBeltId,
  onClose,
}: {
  disciplineId: string;
  belts: BeltRangeView[];
  student: ProgressRow;
  defaultBeltId: string;
  onClose: () => void;
}) {
  const translate = useTranslations("Belts.promotion");
  const [state, formAction, isPending] = useActionState<
    BeltActionState,
    FormData
  >(recordPromotionAction, initialState);
  useActionFeedback(state);
  const closeSheet = useSheetPendingClose(onClose, isPending);

  const promotionSaved = state !== undefined && "ok" in state && state.ok;

  const isFirstBelt = !student.currentBeltName;
  const [selectedBeltId, setSelectedBeltId] = useState(defaultBeltId);
  const [overrideChecked, setOverrideChecked] = useState(false);
  const selectedBelt = belts.find((belt) => belt.id === selectedBeltId);
  const creditDefault = useMemo(
    () => selectedBelt?.requiredTrainings ?? 0,
    [selectedBelt],
  );
  const [manualCredit, setManualCredit] = useState<number | null>(null);
  const currentCredit = manualCredit ?? creditDefault;
  const selectedRequired = selectedBelt?.requiredTrainings ?? 0;
  const attendanceCount = student.attendanceCount;
  const priorCredit =
    student.trainingsCredit + (isFirstBelt ? currentCredit : 0);
  const effectiveTrainings = attendanceCount + priorCredit;
  const remaining = Math.max(0, selectedRequired - effectiveTrainings);
  const needsOverride = effectiveTrainings < selectedRequired;

  return (
    <SheetContent className="w-full overflow-y-auto sm:max-w-md">
      <SheetHeader>
        <SheetTitle>{translate("title")}</SheetTitle>
        <SheetDescription>
          {translate("sheetDescription", {
            name: student.name,
            current: student.currentBeltName ?? translate("unranked"),
          })}
        </SheetDescription>
      </SheetHeader>
      <ActionForm
        action={formAction}
        className="flex flex-1 flex-col gap-4 px-4 pb-4"
      >
        <input type="hidden" name="studentId" value={student.studentId} />
        <input type="hidden" name="disciplineId" value={disciplineId} />

        <div className="bg-muted/30 grid gap-2 rounded-xl border p-3 text-sm">
          <div className="flex items-start justify-between gap-3">
            <span className="text-muted-foreground">
              {translate("currentBelt")}
            </span>
            <span className="text-end font-medium">
              {student.currentBeltName ? (
                <BeltChip
                  name={student.currentBeltName}
                  colorHex={student.currentBeltColor}
                />
              ) : (
                translate("unranked")
              )}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-muted-foreground">
              {translate("targetBelt")}
            </span>
            <span className="text-end font-medium">
              {selectedBelt ? (
                <BeltChip
                  name={selectedBelt.name}
                  colorHex={selectedBelt.colorHex}
                />
              ) : (
                "—"
              )}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-muted-foreground">
              {translate("requirement")}
            </span>
            <span className="text-end font-medium tabular-nums">
              {translate("requirementValue", { count: selectedRequired })}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-muted-foreground">
              {translate("recordedValue")}
            </span>
            <span className="text-end font-medium tabular-nums">
              {effectiveTrainings} / {selectedRequired}
              {remaining > 0
                ? ` · ${translate("remaining", { count: remaining })}`
                : ""}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-muted-foreground">
              {translate("eligibilityState")}
            </span>
            {needsOverride ? (
              <Badge
                variant="secondary"
                className="bg-warning/10 text-warning-text"
              >
                {translate("overrideState")}
              </Badge>
            ) : (
              <Badge
                variant="secondary"
                className="bg-success/10 text-success-text"
              >
                {translate("eligibleState")}
              </Badge>
            )}
          </div>
        </div>

        <FormField
          label={translate("belt")}
          htmlFor="promotion-belt"
          helpText={translate("skipHint")}
        >
          <select
            id="promotion-belt"
            name="beltRangeEntryId"
            defaultValue={defaultBeltId}
            onChange={(event) => setSelectedBeltId(event.target.value)}
            className={selectClassName}
            required
          >
            {belts.map((belt) => (
              <option key={belt.id} value={belt.id}>
                {belt.name}
                {student.currentBeltName === belt.name
                  ? translate("current")
                  : ""}
              </option>
            ))}
          </select>
        </FormField>
        {isFirstBelt ? (
          <div className="grid gap-2">
            <FormField
              label={translate("credit")}
              htmlFor="promotion-credit"
              helpText={translate("creditHint", {
                belt: selectedBelt?.name ?? translate("belt"),
                count: creditDefault,
              })}
            >
              <Input
                id="promotion-credit"
                name="trainingsCredit"
                type="number"
                min={0}
                max={9999}
                key={selectedBeltId}
                value={manualCredit ?? creditDefault}
                onChange={(event) => {
                  setManualCredit(
                    event.target.value === ""
                      ? null
                      : Number(event.target.value),
                  );
                }}
              />
            </FormField>
            <InfoCallout tone="info" title={translate("firstBeltCreditTitle")}>
              {translate("firstBeltCreditBody")}
            </InfoCallout>
          </div>
        ) : null}
        <FormField label={translate("date")} htmlFor="promotion-date">
          <Input
            id="promotion-date"
            name="awardedAt"
            type="date"
            defaultValue={localCalendarDateIso()}
            required
          />
        </FormField>
        <FormField label={translate("notes")} htmlFor="promotion-notes">
          <Textarea
            id="promotion-notes"
            name="notes"
            rows={4}
            placeholder={translate("notesPlaceholder")}
          />
        </FormField>
        {needsOverride ? (
          <div className="flex flex-col gap-3">
            <label className="border-warning/30 bg-warning/10 flex items-start gap-2 rounded-xl border p-3 text-sm">
              <Checkbox
                name="overrideEligibility"
                aria-label={translate("override")}
                checked={overrideChecked}
                onCheckedChange={(checked) =>
                  setOverrideChecked(checked === true)
                }
                className="mt-0.5"
              />
              <span>
                <span className="text-warning-text font-medium">
                  {translate("override")}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {translate("overrideHint", {
                    current: effectiveTrainings,
                    required: selectedRequired,
                    belt: selectedBelt?.name ?? translate("belt"),
                  })}
                </span>
              </span>
            </label>
            <FormField
              label={translate("overrideReason")}
              htmlFor="promotion-override-reason"
              helpText={translate("overrideReasonHint")}
            >
              <Textarea
                id="promotion-override-reason"
                name="overrideReason"
                rows={2}
                maxLength={500}
                required={overrideChecked}
                placeholder={translate("overrideReasonPlaceholder")}
              />
            </FormField>
          </div>
        ) : null}

        <div className="rounded-xl border p-3 text-sm">
          <h3 className="mb-2 font-medium">{translate("trainingHistory")}</h3>
          <dl className="grid gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                {translate("attendanceSessions")}
              </dt>
              <dd className="tabular-nums">
                {translate("sessionsCount", { count: attendanceCount })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                {translate("priorCredit")}
              </dt>
              <dd className="tabular-nums">
                {translate("sessionsCount", { count: priorCredit })}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-t pt-1.5 font-medium">
              <dt>{translate("totalTrainings")}</dt>
              <dd className="tabular-nums">
                {translate("sessionsCount", { count: effectiveTrainings })}
              </dd>
            </div>
          </dl>
        </div>

        <InfoCallout tone="info" title={translate("whatHappensTitle")}>
          {translate("whatHappensBody", {
            belt: selectedBelt?.name ?? translate("belt"),
          })}
        </InfoCallout>

        {state && "error" in state ? (
          <p className="text-destructive-text text-sm" role="alert">
            {state.error}
          </p>
        ) : null}
        {promotionSaved && state && "message" in state ? (
          <p className="text-success-text text-sm" role="status">
            {state.message} {translate("savedHint")}
          </p>
        ) : null}
        <div className="bg-background sticky bottom-0 mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={closeSheet}
            disabled={isPending}
          >
            <X aria-hidden="true" className="size-4" />
            {translate("cancel")}
          </Button>
          {promotionSaved ? (
            <Button type="button" onClick={closeSheet}>
              <Check aria-hidden="true" className="size-4" />
              {translate("done")}
            </Button>
          ) : (
            <SubmitButton
              pending={isPending}
              disabled={isPending}
              icon={<Award aria-hidden="true" className="size-4" />}
            >
              {isPending ? translate("recording") : translate("record")}
            </SubmitButton>
          )}
        </div>
      </ActionForm>
    </SheetContent>
  );
}
