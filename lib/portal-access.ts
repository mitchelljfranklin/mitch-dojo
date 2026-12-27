import { cookies } from "next/headers";

import { prisma } from "@/lib/prisma";
import { getLearnerSession, type LearnerSession } from "@/lib/learner-auth";
import {
  getHouseholdPortalChildren,
  resolvePortalToken,
} from "@/lib/db/portal";
import { listAccessibleStudents, type LearnerStudent } from "@/lib/db/learners";

// The member portal accepts either a learner account session (Phase 1) or the
// legacy magic-link token cookie. Every portal read/write resolves access
// through this context so the two sign-in paths behave identically.

const PORTAL_COOKIE = "portal_token";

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
    if (students.length > 0) {
      return {
        source: "learner",
        accountId: session.accountId,
        students,
        householdId: null,
      };
    }
    // An account with no linked students falls through to the legacy token
    // path, so an emailed portal link still works.
  }

  const cookieStore = await cookies();
  const access = await resolvePortalToken(
    cookieStore.get(PORTAL_COOKIE)?.value ?? "",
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
