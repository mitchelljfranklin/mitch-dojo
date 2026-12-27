"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { UserPlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type HouseholdStudentOptionView = {
  id: string;
  name: string;
  householdId: string | null;
  householdName: string | null;
  beltName: string | null;
  beltColorHex: string | null;
};

export function HouseholdMembersField({
  selectedIds,
  onChange,
  students,
  error,
  fieldPrefix,
}: {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  students: HouseholdStudentOptionView[];
  error?: string;
  fieldPrefix: string;
}) {
  const translate = useTranslations("Students.households");
  const [addId, setAddId] = useState("");
  const studentById = new Map(students.map((student) => [student.id, student]));
  const available = students.filter(
    (student) => !selectedIds.includes(student.id),
  );

  const addStudent = () => {
    if (!addId) return;
    if (!selectedIds.includes(addId)) {
      onChange([...selectedIds, addId]);
    }
    setAddId("");
  };

  return (
    <div className="flex flex-col gap-3">
      <input type="hidden" name="studentRosterSubmitted" value="1" />
      {selectedIds.map((studentId) => (
        <input
          key={studentId}
          type="hidden"
          name="studentIds"
          value={studentId}
        />
      ))}
      <div>
        <h3 className="text-sm font-medium">{translate("studentsTitle")}</h3>
        <p className="text-muted-foreground text-xs">
          {translate("studentsHint")}
        </p>
      </div>
      {selectedIds.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {translate("noStudents")}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {selectedIds.map((studentId) => {
            const student = studentById.get(studentId);
            const name = student?.name ?? studentId;
            return (
              <li
                key={studentId}
                className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  {student?.beltColorHex ? (
                    <span
                      aria-hidden="true"
                      className="border-border size-3 shrink-0 rounded-full border"
                      style={{ backgroundColor: student.beltColorHex }}
                    />
                  ) : null}
                  <span className="min-w-0">
                    <span className="block truncate font-medium" dir="auto">
                      {name}
                    </span>
                    {student?.beltName ? (
                      <span className="text-muted-foreground block text-xs">
                        {student.beltName}
                      </span>
                    ) : null}
                  </span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-destructive-text"
                  aria-label={translate("removeStudent", { name })}
                  onClick={() =>
                    onChange(selectedIds.filter((id) => id !== studentId))
                  }
                >
                  <X aria-hidden="true" className="size-4" />
                  {translate("remove")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <FormField
          label={translate("addExisting")}
          htmlFor={`${fieldPrefix}-add-student`}
          className="min-w-56 flex-1"
          error={error}
        >
          {(controlProps) => (
            <Select value={addId} onValueChange={setAddId}>
              <SelectTrigger {...controlProps}>
                <SelectValue placeholder={translate("chooseStudent")} />
              </SelectTrigger>
              <SelectContent>
                {available.length === 0 ? (
                  <SelectItem value="__none__" disabled>
                    {translate("allStudentsAdded")}
                  </SelectItem>
                ) : (
                  available.map((student) => (
                    <SelectItem key={student.id} value={student.id}>
                      <span dir="auto">{student.name}</span>
                      {student.householdName
                        ? ` · ${translate("currentHousehold", {
                            name: student.householdName,
                          })}`
                        : ""}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          )}
        </FormField>
        <Button
          type="button"
          variant="secondary"
          disabled={!addId}
          onClick={addStudent}
        >
          <UserPlus aria-hidden="true" className="size-4" />
          {translate("addStudent")}
        </Button>
      </div>
    </div>
  );
}

export function HouseholdInheritanceCallout() {
  const translate = useTranslations("Students.households");
  return (
    <div className="bg-muted/30 flex flex-col gap-1 rounded-xl border p-3 text-sm">
      <p className="font-medium">{translate("inheritanceTitle")}</p>
      <p className="text-muted-foreground text-xs">
        {translate("inheritanceBody")}
      </p>
    </div>
  );
}
