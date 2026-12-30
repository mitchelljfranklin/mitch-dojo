import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";
import { getLearnerSession, type LearnerSession } from "@/lib/learner-auth";
import {
  getHouseholdPortalChildren,
  resolvePortalToken,
} from "@/lib/db/portal";
import { listAccessibleStudents, type LearnerStudent } from "@/lib/db/learners";
import { PORTAL_TOKEN_COOKIE } from "@/lib/portal-cookie";

// The member portal accepts either a learner account session (Phase 1) or the
// legacy magic-link token cookie. Every portal read/write resolves access
// through this context so the two sign-in paths behave identically.

export type PortalAccess = {
  source: "learner" | "token";
  accountId: string | null;
  students: LearnerStudent[];
  householdId: string | null;
};

export async function getPortalAccess(
  resolvedSession?: LearnerSession | null,
): Promise<PortalAccess | null> {
  const session =
    resolvedSession === undefined ? await getLearnerSession() : resolvedSession;
  if (session) {
    const students = await listAccessibleStudents(session.accountId);
    if (students.length === 0) {
      return null;
    }
    return {
      source: "learner",
      accountId: session.accountId,
      students,
      householdId: null,
    };
  }

  const cookieStore = await cookies();
  const access = await resolvePortalToken(
    cookieStore.get(PORTAL_TOKEN_COOKIE)?.value ?? "",
  );
  if (!access) return null;

  if (access.studentId) {
    const student = await prisma.student.findUnique({
      where: { id: access.studentId },
      select: { id: true, firstName: true, lastName: true },
    });
    return student
      ? {
          source: "token",
          accountId: null,
          students: [student],
          householdId: null,
        }
      : null;
  }

  if (access.householdId) {
    const children = await getHouseholdPortalChildren(access.householdId);
    return {
      source: "token",
      accountId: null,
      students: children,
      householdId: access.householdId,
    };
  }

  return null;
}

export function portalAccessHasStudent(
  access: PortalAccess,
  studentId: string,
): boolean {
  return access.students.some((student) => student.id === studentId);
}
