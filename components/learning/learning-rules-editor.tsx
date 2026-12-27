"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

type DisciplineOption = {
  id: string;
  name: string;
  beltRangeEntries: { id: string; name: string; order: number }[];
};

type RuleRow = {
  disciplineId: string;
  minimumBeltId: string;
};

export function LearningRulesEditor({
  disciplines,
  initialRules,
  onDirtyChange,
}: {
  disciplines: DisciplineOption[];
  initialRules: { disciplineId: string; minimumBeltId: string | null }[];
  onDirtyChange?: () => void;
}) {
  const translate = useTranslations("AdminLearning");
  const [rows, setRows] = useState<RuleRow[]>(
    initialRules.map((rule) => ({
      disciplineId: rule.disciplineId,
      minimumBeltId: rule.minimumBeltId ?? "",
    })),
  );

  const serialized = JSON.stringify(
    rows
      .filter((row) => row.disciplineId.length > 0)
      .map((row) => ({
        disciplineId: row.disciplineId,
        minimumBeltId: row.minimumBeltId || null,
      })),
  );

  function updateRow(index: number, update: Partial<RuleRow>) {
    onDirtyChange?.();
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...update } : row,
      ),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name="rules" value={serialized} />
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">{translate("rulesTitle")}</h2>
        <p className="text-muted-foreground text-xs">
          {translate("rulesDescription")}
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{translate("noRules")}</p>
      ) : null}

      {rows.map((row, index) => {
        const discipline = disciplines.find(
          (candidate) => candidate.id === row.disciplineId,
        );
        return (
          <div
            key={index}
            className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <FormField
              label={translate("discipline")}
              htmlFor={`rule-discipline-${index}`}
            >
              <select
                id={`rule-discipline-${index}`}
                className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2"
                value={row.disciplineId}
                onChange={(event) =>
                  updateRow(index, {
                    disciplineId: event.target.value,
                    minimumBeltId: "",
                  })
                }
              >
                <option value="">{translate("chooseDiscipline")}</option>
                {disciplines.map((candidate) => (
                  <option key={candidate.id} value={candidate.id} dir="auto">
                    {candidate.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField
              label={translate("minimumBelt")}
              htmlFor={`rule-belt-${index}`}
            >
              <select
                id={`rule-belt-${index}`}
                className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2 disabled:opacity-60"
                value={row.minimumBeltId}
                disabled={!discipline}
                onChange={(event) =>
                  updateRow(index, { minimumBeltId: event.target.value })
                }
              >
                <option value="">{translate("anyRank")}</option>
                {(discipline?.beltRangeEntries ?? []).map((belt) => (
                  <option key={belt.id} value={belt.id} dir="auto">
                    {belt.name}
                  </option>
                ))}
              </select>
            </FormField>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onDirtyChange?.();
                setRows((current) =>
                  current.filter((_, rowIndex) => rowIndex !== index),
                );
              }}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {translate("removeRule")}
            </Button>
          </div>
        );
      })}

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onDirtyChange?.();
            setRows((current) => [
              ...current,
              { disciplineId: "", minimumBeltId: "" },
            ]);
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          {translate("addRule")}
        </Button>
      </div>
    </div>
  );
}
