import { cache } from "react";
import { cookies } from "next/headers";

import { getLearnerSession } from "@/lib/learner-auth";
import { listAccessibleStudents, type LearnerStudent } from "@/lib/db/learners";

export type LearningContext = {
  accountId: string;
  email: string;
  students: LearnerStudent[];
  activeStudentId: string | null;
  activeStudentName: string | null;
};

export const getLearningContext = cache(
  async (): Promise<LearningContext | null> => {
    const session = await getLearnerSession();
    if (!session) return null;

    const students = await listAccessibleStudents(session.accountId);
    const cookieStore = await cookies();
    const selected = cookieStore.get("learning_child")?.value;
    const active =
      students.find((student) => student.id === selected) ??
      students[0] ??
      null;

    return {
      accountId: session.accountId,
      email: session.email,
      students,
      activeStudentId: active?.id ?? null,
      activeStudentName: active
        ? `${active.firstName} ${active.lastName}`
        : null,
    };
  },
);
