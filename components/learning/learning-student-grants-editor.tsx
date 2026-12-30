"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  status: string;
  disciplines: string[];
};

export function LearningStudentGrantsEditor({
  students,
  initialStudentIds,
  onDirtyChange,
}: {
  students: StudentOption[];
  initialStudentIds: string[];
  onDirtyChange?: () => void;
}) {
  const translate = useTranslations("AdminLearning");
  const translateStudents = useTranslations("Students");
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(initialStudentIds),
  );
  const [filter, setFilter] = useState("");

  const visibleStudents = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return students;
    return students.filter((student) =>
      [
        `${student.firstName} ${student.lastName}`,
        student.email ?? "",
        student.disciplines.join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [students, filter]);

  function toggle(studentId: string, checked: boolean) {
    onDirtyChange?.();
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(studentId);
      else next.delete(studentId);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        type="hidden"
        name="studentIds"
        value={JSON.stringify([...selected])}
      />
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">{translate("grantsTitle")}</h2>
        <p className="text-muted-foreground text-xs">
          {translate("grantsDescription")}
        </p>
      </div>

      <p className="text-muted-foreground text-xs">
        {translate("grantsCount", { count: selected.size })}
        {selected.size === 0 ? ` · ${translate("grantsEmpty")}` : ""}
      </p>

      <FormField label={translate("grantsFilter")} htmlFor="grants-filter">
        <Input
          id="grants-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          dir="auto"
          placeholder={translate("grantsFilter")}
        />
      </FormField>

      <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
        {visibleStudents.length === 0 ? (
          <li className="text-muted-foreground p-3 text-sm">
            {translate("grantsNoMatch")}
          </li>
        ) : (
          visibleStudents.map((student) => (
            <li key={student.id}>
              <label className="flex cursor-pointer items-center gap-2 p-2 text-sm">
                <Checkbox
                  checked={selected.has(student.id)}
                  onCheckedChange={(checked) =>
                    toggle(student.id, checked === true)
                  }
                />
                <span className="flex min-w-0 flex-col">
                  <span dir="auto">
                    {student.firstName} {student.lastName}
                  </span>
                  {student.email || student.disciplines.length > 0 ? (
                    <span
                      className="text-muted-foreground text-xs break-words"
                      dir="auto"
                    >
                      {[student.email, student.disciplines.join(", ")]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                  {student.status !== "ACTIVE" && student.status !== "TRIAL" ? (
                    <span className="text-warning-text text-xs">
                      {translateStudents(`status.${student.status}`)}
                    </span>
                  ) : null}
                </span>
              </label>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
