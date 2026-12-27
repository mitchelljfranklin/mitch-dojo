"use client";

import { ActionForm } from "@/components/action-form";
import { localCalendarDateIso } from "@/lib/calendar-date";

import { useCallback, useMemo, useState, useActionState } from "react";
import { useTranslations } from "next-intl";
import { Award, Check, RotateCcw, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/section-card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/empty-state";
import { FilterBar, FilterField } from "@/components/filter-bar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  recordPromotionAction,
  type BeltActionState,
} from "@/lib/actions/belts";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { useUrlFilters } from "@/hooks/use-url-filters";
import { useSheetTriggerFocus } from "@/hooks/use-action-sheet";
import type { BeltRangeView } from "./belt-ladder-manager";
import type { ProgressRow } from "@/lib/db/belts";

type ProgressTableProps = {
  disciplineId: string;
  belts: BeltRangeView[];
  rows: ProgressRow[];
  canEdit: boolean;
};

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
              <div className="divide-border flex flex-col divide-y rounded-lg border">
                {filteredRows.map((row) => (
                  <div
                    key={row.studentId}
                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium" dir="auto">
                        {row.name}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {row.currentBeltName
                          ? translate("trainings", {
                              count: row.trainingsTotal,
                            })
                          : translate("noBelt")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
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
                      {row.nextBeltName && row.requiredTrainings !== null ? (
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
                      ) : null}
                      {canEdit ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={(event) => {
                            rememberTrigger(event.currentTarget);
                            setPromoting(row);
                            setDefaultBeltId(defaultBeltIdFor(row, belts));
                          }}
                        >
                          <Award aria-hidden="true" className="size-4" />
                          {translate("promote")}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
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

  const promotionSaved = state !== undefined && "ok" in state && state.ok;

  // First belt in the discipline: the instructor can credit prior trainings
  // (transferring student whose history lives outside the system) so the
  // progression counter continues from where the student realistically is.
  const isFirstBelt = !student.currentBeltName;
  const [selectedBeltId, setSelectedBeltId] = useState(defaultBeltId);
  const selectedBelt = belts.find((belt) => belt.id === selectedBeltId);
  const creditDefault = useMemo(
    () => selectedBelt?.requiredTrainings ?? 0,
    [selectedBelt],
  );
  // The credit input is controlled: null = follow the selected belt's
  // requirement (the prefilled default), a number = instructor's override.
  // It resets when the belt changes via the input's key below.
  const [manualCredit, setManualCredit] = useState<number | null>(null);
  // The gate in the action counts the credit entered alongside a first-belt
  // promotion, so the live eligibility check mirrors that: selected belt's
  // requirement vs the student's local count + the current credit value.
  const currentCredit = manualCredit ?? creditDefault;
  const selectedRequired = selectedBelt?.requiredTrainings ?? 0;
  const effectiveTrainings = isFirstBelt
    ? student.trainingsTotal + currentCredit
    : student.trainingsTotal;
  const needsOverride = effectiveTrainings < selectedRequired;

  return (
    <SheetContent className="w-full overflow-y-auto sm:max-w-md">
      <SheetHeader>
        <SheetTitle>{translate("title")}</SheetTitle>
        <SheetDescription>
          {translate(student.isEligible ? "eligible" : "notEligible", {
            name: student.name,
          })}
        </SheetDescription>
      </SheetHeader>
      <ActionForm
        action={formAction}
        className="flex flex-1 flex-col gap-4 px-4"
      >
        <input type="hidden" name="studentId" value={student.studentId} />
        <input type="hidden" name="disciplineId" value={disciplineId} />
        <FormField
          label={translate("belt")}
          htmlFor="promotion-belt"
          helpText={translate("skipHint")}
        >
          {/* Uncontrolled with a mount-time default: React 19 resets forms
              after every action, which would revert a controlled select to
              the browser default between attempts. */}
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
                  event.target.value === "" ? null : Number(event.target.value),
                );
              }}
            />
          </FormField>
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
          <label className="border-warning/30 bg-warning/10 flex items-start gap-2 rounded-xl border p-3 text-sm">
            <Checkbox
              name="overrideEligibility"
              defaultChecked={false}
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
        ) : null}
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
        <SheetFooter className="px-0">
          {promotionSaved ? (
            <Button type="button" onClick={onClose}>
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
          <Button type="button" variant="outline" onClick={onClose}>
            <X aria-hidden="true" className="size-4" />
            {translate("cancel")}
          </Button>
        </SheetFooter>
      </ActionForm>
    </SheetContent>
  );
}
