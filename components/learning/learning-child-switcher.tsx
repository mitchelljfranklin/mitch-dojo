"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import type { LearnerStudent } from "@/lib/db/learners";
import { setLearningChildAction } from "@/lib/actions/learning";

export function LearningChildSwitcher({
  students,
  activeStudentId,
}: {
  students: LearnerStudent[];
  activeStudentId: string;
}) {
  const translate = useTranslations("LearningUI.nav");
  const pathname = usePathname();

  if (students.length <= 1) return null;

  return (
    <form action={setLearningChildAction}>
      <input type="hidden" name="next" value={pathname} />
      <label className="sr-only" htmlFor="learning-child">
        {translate("child")}
      </label>
      <select
        id="learning-child"
        name="studentId"
        dir="auto"
        defaultValue={activeStudentId}
        className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-8 max-w-48 rounded-md border px-2 text-xs outline-none focus-visible:ring-2"
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {students.map((student) => (
          <option key={student.id} value={student.id} dir="auto">
            {student.firstName} {student.lastName}
          </option>
        ))}
      </select>
    </form>
  );
}
