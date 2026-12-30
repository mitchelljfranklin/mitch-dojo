import bcrypt from "bcryptjs";

import { type Prisma } from "../../prisma/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { expiryFromNow, generateAccessToken, hashToken } from "@/lib/tokens";
import type { SsoProviderKey } from "@/lib/db/sso";
import { isPrismaUniqueError } from "@/lib/prisma-errors";

// Learner identities for the learning portal. Accounts are invite-only and
// deliberately separate from staff Users: a learner never receives an admin
// role, and staff SSO identities can never collide with learner identities.

export const LEARNER_PASSWORD_MIN_LENGTH = 12;
export const LEARNER_INVITE_TTL_DAYS = 14;
export const LEARNER_MAGIC_LINK_TTL_MINUTES = 15;
export const LEARNER_PASSWORD_RESET_TTL_MINUTES = 60;

const PASSWORD_SALT_ROUNDS = 12;

// Same approach as staff credentials: compare against a fixed hash when the
// email is unknown or the account has no local password, so timing does not
// reveal which accounts exist.
const DUMMY_PASSWORD_HASH =
  "$2b$12$iIIOOjp9GGWAgglEGtVJBOhQmPdNs1ftN248IlXiiyu6rIU979Owq";

export function normalizeLearnerEmail(email: string): string {
  return email.trim().toLowerCase();
}

export type LearnerAccountRecord = {
  id: string;
  email: string;
  name: string | null;
  passwordHash: string | null;
  disabled: boolean;
  sessionVersion: number;
  lastLoginAt: Date | null;
};

export async function findLearnerAccountByEmail(
  email: string,
): Promise<LearnerAccountRecord | null> {
  return prisma.learnerAccount.findUnique({
    where: { email: normalizeLearnerEmail(email) },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      disabled: true,
      sessionVersion: true,
      lastLoginAt: true,
    },
  });
}

export async function getLearnerAccountById(
  accountId: string,
): Promise<LearnerAccountRecord | null> {
  return prisma.learnerAccount.findUnique({
    where: { id: accountId },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      disabled: true,
      sessionVersion: true,
      lastLoginAt: true,
    },
  });
}

export async function verifyLearnerCredentials(
  email: string,
  password: string,
): Promise<LearnerAccountRecord | null> {
  const account = await findLearnerAccountByEmail(email);
  if (!account) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    return null;
  }
  if (account.disabled || !account.passwordHash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    return null;
  }
  const valid = await bcrypt.compare(password, account.passwordHash);
  return valid ? account : null;
}

export async function createLearnerAccount(input: {
  email: string;
  name?: string | null;
  password?: string;
}): Promise<LearnerAccountRecord> {
  const passwordHash = input.password
    ? await bcrypt.hash(input.password, PASSWORD_SALT_ROUNDS)
    : null;
  return prisma.learnerAccount.create({
    data: {
      email: normalizeLearnerEmail(input.email),
      name: input.name?.trim() || null,
      passwordHash,
    },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      disabled: true,
      sessionVersion: true,
      lastLoginAt: true,
    },
  });
}

export async function setLearnerPassword(
  accountId: string,
  password: string,
): Promise<void> {
  const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
  // A password change invalidates outstanding one-time tokens and existing
  // sessions so a pre-existing link or stolen cookie cannot be replayed.
  await prisma.$transaction([
    prisma.learnerAccount.update({
      where: { id: accountId },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    }),
    prisma.learnerSignInToken.deleteMany({ where: { accountId } }),
    prisma.learnerPasswordResetToken.deleteMany({ where: { accountId } }),
  ]);
}

async function revokeLinkedPortalTokens(
  tx: Prisma.TransactionClient,
  accountId: string,
): Promise<number> {
  const [studentLinks, householdLinks] = await Promise.all([
    tx.learnerAccountStudent.findMany({
      where: { accountId },
      select: { studentId: true },
    }),
    tx.learnerAccountHousehold.findMany({
      where: { accountId },
      select: { householdId: true },
    }),
  ]);
  const directStudentIds = studentLinks.map((link) => link.studentId);
  const linkedHouseholdIds = new Set(
    householdLinks.map((link) => link.householdId),
  );
  const directStudents =
    directStudentIds.length > 0
      ? await tx.student.findMany({
          where: { id: { in: directStudentIds } },
          select: { id: true, householdId: true },
        })
      : [];
  for (const student of directStudents) {
    if (student.householdId) linkedHouseholdIds.add(student.householdId);
  }
  const householdStudents =
    linkedHouseholdIds.size > 0
      ? await tx.student.findMany({
          where: { householdId: { in: [...linkedHouseholdIds] } },
          select: { id: true },
        })
      : [];
  const accessibleStudentIds = new Set([
    ...directStudentIds,
    ...householdStudents.map((student) => student.id),
  ]);
  const filters: Prisma.PortalTokenWhereInput[] = [];
  if (accessibleStudentIds.size > 0) {
    filters.push({ studentId: { in: [...accessibleStudentIds] } });
  }
  if (linkedHouseholdIds.size > 0) {
    filters.push({ householdId: { in: [...linkedHouseholdIds] } });
  }
  if (filters.length === 0) return 0;
  const deleted = await tx.portalToken.deleteMany({
    where: { OR: filters },
  });
  return deleted.count;
}

export async function setLearnerAccountDisabled(
  accountId: string,
  disabled: boolean,
): Promise<{ email: string } | null> {
  return prisma.$transaction(async (tx) => {
    const account = await tx.learnerAccount.findUnique({
      where: { id: accountId },
      select: { email: true },
    });
    if (!account) return null;
    await tx.learnerAccount.update({
      where: { id: accountId },
      data: { disabled, sessionVersion: { increment: 1 } },
    });
    if (disabled) {
      await revokeLinkedPortalTokens(tx, accountId);
    }
    return { email: account.email };
  });
}

// Permanently removes a learner account, its links/tokens, and any legacy
// portal-link tokens for the linked students/households. Accepted invites keep
// their row but lose the account reference (SetNull).
export async function deleteLearnerAccount(
  accountId: string,
): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    const account = await tx.learnerAccount.findUnique({
      where: { id: accountId },
      select: { email: true },
    });
    if (!account) return null;
    await revokeLinkedPortalTokens(tx, accountId);
    await tx.learnerAccount.delete({ where: { id: accountId } });
    return account.email;
  });
}

export async function recordLearnerLogin(accountId: string): Promise<void> {
  await prisma.learnerAccount
    .update({
      where: { id: accountId },
      data: { lastLoginAt: new Date() },
    })
    .catch(() => undefined);
}

// --------------- account access ---------------

export type LearnerStudent = {
  id: string;
  firstName: string;
  lastName: string;
};

export async function listAccessibleStudents(
  accountId: string,
): Promise<LearnerStudent[]> {
  const [directLinks, householdLinks] = await Promise.all([
    prisma.learnerAccountStudent.findMany({
      where: { accountId },
      select: { studentId: true },
    }),
    prisma.learnerAccountHousehold.findMany({
      where: { accountId },
      select: { householdId: true },
    }),
  ]);

  const [directStudents, householdStudents] = await Promise.all([
    directLinks.length > 0
      ? prisma.student.findMany({
          where: { id: { in: directLinks.map((link) => link.studentId) } },
          select: { id: true, firstName: true, lastName: true },
        })
      : Promise.resolve([]),
    householdLinks.length > 0
      ? prisma.student.findMany({
          where: {
            householdId: { in: householdLinks.map((link) => link.householdId) },
          },
          select: { id: true, firstName: true, lastName: true },
        })
      : Promise.resolve([]),
  ]);

  const byId = new Map<string, LearnerStudent>();
  for (const student of [...directStudents, ...householdStudents]) {
    byId.set(student.id, student);
  }
  return [...byId.values()].sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(
      `${b.lastName} ${b.firstName}`,
    ),
  );
}

export type LearnerAccountScopeStudent = {
  id: string;
  firstName: string;
  lastName: string;
  relationship: "SELF" | "GUARDIAN";
  viaHousehold: boolean;
};

export type LearnerAccountScope = {
  householdNames: string[];
  students: LearnerAccountScopeStudent[];
};

// Linked students plus the households behind them, for the learner account
// page's "what this account can open" context.
export async function getLearnerAccountScope(
  accountId: string,
): Promise<LearnerAccountScope> {
  const [directLinks, householdLinks] = await Promise.all([
    prisma.learnerAccountStudent.findMany({
      where: { accountId },
      select: {
        relationship: true,
        student: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.learnerAccountHousehold.findMany({
      where: { accountId },
      select: {
        household: {
          select: {
            name: true,
            students: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
      },
    }),
  ]);

  const byId = new Map<string, LearnerAccountScopeStudent>();
  for (const link of directLinks) {
    byId.set(link.student.id, {
      ...link.student,
      relationship: link.relationship,
      viaHousehold: false,
    });
  }
  for (const link of householdLinks) {
    for (const student of link.household.students) {
      const existing = byId.get(student.id);
      if (existing) {
        existing.viaHousehold = true;
      } else {
        byId.set(student.id, {
          ...student,
          relationship: "GUARDIAN",
          viaHousehold: true,
        });
      }
    }
  }

  return {
    householdNames: householdLinks
      .map((link) => link.household.name)
      .sort((a, b) => a.localeCompare(b)),
    students: [...byId.values()].sort((a, b) =>
      `${a.lastName} ${a.firstName}`.localeCompare(
        `${b.lastName} ${b.firstName}`,
      ),
    ),
  };
}

export async function accountCanAccessStudent(
  accountId: string,
  studentId: string,
): Promise<boolean> {
  const [direct, household] = await Promise.all([
    prisma.learnerAccountStudent.findUnique({
      where: { accountId_studentId: { accountId, studentId } },
      select: { accountId: true },
    }),
    prisma.student.findFirst({
      where: {
        id: studentId,
        householdId: { not: null },
        household: {
          learnerAccounts: { some: { accountId } },
        },
      },
      select: { id: true },
    }),
  ]);
  return Boolean(direct || household);
}

async function linkInviteScope(
  db: Prisma.TransactionClient,
  accountId: string,
  invite: {
    email: string;
    studentId: string | null;
    householdId: string | null;
  },
): Promise<void> {
  const normalizedEmail = normalizeLearnerEmail(invite.email);

  if (invite.studentId) {
    const student = await db.student.findUnique({
      where: { id: invite.studentId },
      select: { email: true },
    });
    const relationship =
      student?.email && normalizeLearnerEmail(student.email) === normalizedEmail
        ? "SELF"
        : "GUARDIAN";
    await db.learnerAccountStudent.upsert({
      where: {
        accountId_studentId: { accountId, studentId: invite.studentId },
      },
      update: {},
      create: { accountId, studentId: invite.studentId, relationship },
    });
  }

  if (invite.householdId) {
    await db.learnerAccountHousehold.upsert({
      where: {
        accountId_householdId: { accountId, householdId: invite.householdId },
      },
      update: {},
      create: { accountId, householdId: invite.householdId },
    });
  }
}

async function acceptPendingInvitesInTransaction(
  tx: Prisma.TransactionClient,
  email: string,
  accountId: string,
  now: Date,
): Promise<void> {
  const normalizedEmail = normalizeLearnerEmail(email);
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "learner_invites"
    WHERE "email" = ${normalizedEmail}
      AND "acceptedAt" IS NULL
      AND "expiresAt" > ${now}
    FOR UPDATE
  `;
  if (locked.length === 0) return;
  const invites = await tx.learnerInvite.findMany({
    where: {
      email: normalizedEmail,
      acceptedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true, email: true, studentId: true, householdId: true },
  });
  for (const invite of invites) {
    await tx.learnerInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: now, acceptedAccountId: accountId },
    });
    await linkInviteScope(tx, accountId, invite);
  }
}

async function acceptPendingInvitesForEmail(
  email: string,
  accountId: string,
): Promise<void> {
  const now = new Date();
  await prisma.$transaction((tx) =>
    acceptPendingInvitesInTransaction(tx, email, accountId, now),
  );
}

// --------------- invites ---------------

export type LearnerInviteDetails = {
  id: string;
  email: string;
  name: string | null;
  expiresAt: Date;
  acceptedAt: Date | null;
  studentId: string | null;
  householdId: string | null;
  studentName: string | null;
  householdName: string | null;
};

export type LearnerInviteRecipientKind = "student" | "guardian" | "household";

export type LearnerInviteRecipientOption = {
  value: string;
  kind: LearnerInviteRecipientKind;
  email: string;
  name: string;
};

export type LearnerInviteTarget = {
  scope: "student" | "household";
  scopeLabel: string;
  recipients: LearnerInviteRecipientOption[];
};

function addInviteRecipient(
  recipients: LearnerInviteRecipientOption[],
  seen: Set<string>,
  recipient: LearnerInviteRecipientOption,
) {
  const email = recipient.email.trim();
  const key = email.toLowerCase();
  if (!email || seen.has(key)) return;
  seen.add(key);
  recipients.push({ ...recipient, email });
}

export async function getLearnerInviteTarget(input: {
  studentId?: string;
  householdId?: string;
}): Promise<LearnerInviteTarget | null> {
  if (Boolean(input.studentId) === Boolean(input.householdId)) return null;
  const recipients: LearnerInviteRecipientOption[] = [];
  const seen = new Set<string>();

  if (input.studentId) {
    const student = await prisma.student.findUnique({
      where: { id: input.studentId },
      select: {
        firstName: true,
        lastName: true,
        email: true,
        guardianName: true,
        guardianEmail: true,
      },
    });
    if (!student) return null;
    const fullName = `${student.firstName} ${student.lastName}`;
    if (student.guardianEmail) {
      addInviteRecipient(recipients, seen, {
        value: "guardian",
        kind: "guardian",
        email: student.guardianEmail,
        name: student.guardianName?.trim() || fullName,
      });
    }
    if (student.email) {
      addInviteRecipient(recipients, seen, {
        value: "student",
        kind: "student",
        email: student.email,
        name: fullName,
      });
    }
    if (recipients.length === 0) return null;
    return { scope: "student", scopeLabel: fullName, recipients };
  }

  const household = await prisma.household.findUnique({
    where: { id: input.householdId },
    select: {
      name: true,
      contactName: true,
      contactEmail: true,
      students: {
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          guardianName: true,
          guardianEmail: true,
        },
      },
    },
  });
  if (!household) return null;
  if (household.contactEmail) {
    addInviteRecipient(recipients, seen, {
      value: "household-contact",
      kind: "household",
      email: household.contactEmail,
      name: household.contactName?.trim() || household.name,
    });
  }
  household.students.forEach((student) => {
    const fullName = `${student.firstName} ${student.lastName}`;
    if (student.email) {
      addInviteRecipient(recipients, seen, {
        value: `student-${student.id}`,
        kind: "student",
        email: student.email,
        name: fullName,
      });
    }
    if (student.guardianEmail) {
      addInviteRecipient(recipients, seen, {
        value: `guardian-${student.id}`,
        kind: "guardian",
        email: student.guardianEmail,
        name: student.guardianName?.trim() || fullName,
      });
    }
  });
  if (recipients.length === 0) return null;
  return { scope: "household", scopeLabel: household.name, recipients };
}

export async function createLearnerInvite(input: {
  email: string;
  name?: string | null;
  studentId?: string | null;
  householdId?: string | null;
  createdById: string | null;
}): Promise<{ rawToken: string; expiresAt: Date; inviteId: string }> {
  if (Boolean(input.studentId) === Boolean(input.householdId)) {
    throw new Error("An invite must target exactly one student or household.");
  }

  const email = normalizeLearnerEmail(input.email);

  // A new invite replaces any pending invite for the same scope regardless of
  // recipient email, so an old link cannot outlive the new one. Delete and
  // create are one transaction so a failed create never leaves no invite.
  const rawToken = generateAccessToken();
  const expiresAt = expiryFromNow(LEARNER_INVITE_TTL_DAYS);
  const invite = await prisma.$transaction(async (tx) => {
    await tx.learnerInvite.deleteMany({
      where: {
        ...(input.studentId
          ? { studentId: input.studentId }
          : { householdId: input.householdId }),
        acceptedAt: null,
      },
    });
    return tx.learnerInvite.create({
      data: {
        email,
        name: input.name?.trim() || null,
        studentId: input.studentId ?? null,
        householdId: input.householdId ?? null,
        tokenHash: hashToken(rawToken),
        expiresAt,
        createdById: input.createdById,
      },
      select: { id: true },
    });
  });

  return { rawToken, expiresAt, inviteId: invite.id };
}

export async function findLearnerInviteByToken(
  rawToken: string,
): Promise<LearnerInviteDetails | null> {
  if (!rawToken) return null;
  const invite = await prisma.learnerInvite.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: {
      id: true,
      email: true,
      name: true,
      expiresAt: true,
      acceptedAt: true,
      studentId: true,
      householdId: true,
      student: { select: { firstName: true, lastName: true } },
      household: { select: { name: true } },
    },
  });
  if (!invite) return null;
  return {
    id: invite.id,
    email: invite.email,
    name: invite.name,
    expiresAt: invite.expiresAt,
    acceptedAt: invite.acceptedAt,
    studentId: invite.studentId,
    householdId: invite.householdId,
    studentName: invite.student
      ? `${invite.student.firstName} ${invite.student.lastName}`
      : null,
    householdName: invite.household?.name ?? null,
  };
}

export async function acceptLearnerInvite(
  rawToken: string,
  accountId: string,
): Promise<boolean> {
  if (!rawToken) return false;
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "learner_invites" WHERE "tokenHash" = ${tokenHash} FOR UPDATE
    `;
    if (locked.length === 0) return false;
    const invite = await tx.learnerInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        email: true,
        studentId: true,
        householdId: true,
        expiresAt: true,
        acceptedAt: true,
      },
    });
    if (!invite || invite.acceptedAt || invite.expiresAt <= now) {
      return false;
    }

    const account = await tx.learnerAccount.findUnique({
      where: { id: accountId },
      select: { email: true, disabled: true },
    });
    if (
      !account ||
      account.disabled ||
      normalizeLearnerEmail(account.email) !==
        normalizeLearnerEmail(invite.email)
    ) {
      return false;
    }

    const claimed = await tx.learnerInvite.updateMany({
      where: { id: invite.id, acceptedAt: null },
      data: { acceptedAt: now, acceptedAccountId: accountId },
    });
    if (claimed.count !== 1) return false;
    await linkInviteScope(tx, accountId, invite);
    return true;
  });
}

export type AcceptLearnerInviteWithNewAccountResult =
  | { outcome: "accepted"; account: LearnerAccountRecord }
  | { outcome: "expired" }
  | { outcome: "account_exists" };

// Creates the learner account and accepts the invite (scope links + single-use
// mark) in one transaction so a stale/replayed invite never leaves an orphan
// account behind.
export async function acceptLearnerInviteWithNewAccount(input: {
  rawToken: string;
  name?: string | null;
  password: string;
}): Promise<AcceptLearnerInviteWithNewAccountResult> {
  if (!input.rawToken) return { outcome: "expired" };
  const tokenHash = hashToken(input.rawToken);
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_SALT_ROUNDS);
  const now = new Date();
  try {
    return await prisma.$transaction(
      async (tx): Promise<AcceptLearnerInviteWithNewAccountResult> => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "learner_invites" WHERE "tokenHash" = ${tokenHash} FOR UPDATE
        `;
        if (locked.length === 0) return { outcome: "expired" };
        const invite = await tx.learnerInvite.findUnique({
          where: { tokenHash },
          select: {
            id: true,
            email: true,
            name: true,
            studentId: true,
            householdId: true,
            expiresAt: true,
            acceptedAt: true,
          },
        });
        if (!invite || invite.acceptedAt || invite.expiresAt <= now) {
          return { outcome: "expired" };
        }
        const email = normalizeLearnerEmail(invite.email);
        const existing = await tx.learnerAccount.findUnique({
          where: { email },
          select: { id: true },
        });
        if (existing) return { outcome: "account_exists" };

        const claimed = await tx.learnerInvite.updateMany({
          where: { id: invite.id, acceptedAt: null },
          data: { acceptedAt: now },
        });
        if (claimed.count !== 1) return { outcome: "expired" };

        const account = await tx.learnerAccount.create({
          data: {
            email,
            name: input.name?.trim() || invite.name?.trim() || null,
            passwordHash,
          },
          select: {
            id: true,
            email: true,
            name: true,
            passwordHash: true,
            disabled: true,
            sessionVersion: true,
            lastLoginAt: true,
          },
        });
        await tx.learnerInvite.update({
          where: { id: invite.id },
          data: { acceptedAccountId: account.id },
        });
        await linkInviteScope(tx, account.id, invite);
        return { outcome: "accepted", account };
      },
    );
  } catch (error: unknown) {
    if (isPrismaUniqueError(error)) return { outcome: "account_exists" };
    throw error;
  }
}

export async function revokeLearnerInvite(
  inviteId: string,
): Promise<{ email: string } | null> {
  const invite = await prisma.learnerInvite.findFirst({
    where: { id: inviteId, acceptedAt: null },
    select: { email: true },
  });
  if (!invite) return null;
  const result = await prisma.learnerInvite.deleteMany({
    where: { id: inviteId, acceptedAt: null },
  });
  return result.count === 1 ? { email: invite.email } : null;
}

export type LearnerAccessSummary = {
  accounts: {
    id: string;
    email: string;
    name: string | null;
    disabled: boolean;
    relationship: "SELF" | "GUARDIAN" | null;
  }[];
  pendingInvite: {
    id: string;
    email: string;
    expiresAt: Date;
  } | null;
};

export async function getStudentLearnerAccess(
  studentId: string,
): Promise<LearnerAccessSummary> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { householdId: true, email: true },
  });
  if (!student) return { accounts: [], pendingInvite: null };

  const [directAccounts, householdAccounts, invites] = await Promise.all([
    prisma.learnerAccountStudent.findMany({
      where: { studentId },
      select: {
        relationship: true,
        account: {
          select: { id: true, email: true, name: true, disabled: true },
        },
      },
    }),
    student.householdId
      ? prisma.learnerAccountHousehold.findMany({
          where: { householdId: student.householdId },
          select: {
            account: {
              select: { id: true, email: true, name: true, disabled: true },
            },
          },
        })
      : Promise.resolve([]),
    prisma.learnerInvite.findMany({
      where: {
        acceptedAt: null,
        expiresAt: { gt: new Date() },
        OR: [
          { studentId },
          ...(student.householdId
            ? [{ householdId: student.householdId }]
            : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, expiresAt: true },
    }),
  ]);

  const accountsById = new Map<
    string,
    LearnerAccessSummary["accounts"][number]
  >();
  for (const link of directAccounts) {
    accountsById.set(link.account.id, {
      ...link.account,
      relationship: link.relationship,
    });
  }
  for (const link of householdAccounts) {
    if (!accountsById.has(link.account.id)) {
      accountsById.set(link.account.id, {
        ...link.account,
        relationship: "GUARDIAN",
      });
    }
  }

  return {
    accounts: [...accountsById.values()],
    pendingInvite: invites[0] ?? null,
  };
}

export async function getHouseholdsLearnerAccess(
  householdIds: string[],
  now: Date = new Date(),
): Promise<Map<string, LearnerAccessSummary>> {
  const result = new Map<string, LearnerAccessSummary>();
  const uniqueIds = [...new Set(householdIds)];
  if (uniqueIds.length === 0) return result;

  for (const householdId of uniqueIds) {
    result.set(householdId, { accounts: [], pendingInvite: null });
  }

  const [links, invites] = await Promise.all([
    prisma.learnerAccountHousehold.findMany({
      where: { householdId: { in: uniqueIds } },
      orderBy: { createdAt: "asc" },
      select: {
        householdId: true,
        account: {
          select: { id: true, email: true, name: true, disabled: true },
        },
      },
    }),
    prisma.learnerInvite.findMany({
      where: {
        householdId: { in: uniqueIds },
        acceptedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, householdId: true, email: true, expiresAt: true },
    }),
  ]);

  for (const link of links) {
    const summary = result.get(link.householdId);
    if (!summary) continue;
    if (!summary.accounts.some((item) => item.id === link.account.id)) {
      summary.accounts.push({
        ...link.account,
        relationship: "GUARDIAN" as const,
      });
    }
  }
  for (const invite of invites) {
    if (!invite.householdId) continue;
    const summary = result.get(invite.householdId);
    if (!summary || summary.pendingInvite) continue;
    summary.pendingInvite = {
      id: invite.id,
      email: invite.email,
      expiresAt: invite.expiresAt,
    };
  }
  return result;
}

export type LearnerAccessOverviewRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  guardianEmail: string | null;
  status: "TRIAL" | "ACTIVE";
  household: { id: string; name: string; contactEmail: string | null } | null;
  accounts: LearnerAccessSummary["accounts"];
  pendingInvite: LearnerAccessSummary["pendingInvite"];
};

export async function listLearnerAccessOverview(): Promise<
  LearnerAccessOverviewRow[]
> {
  const students = await prisma.student.findMany({
    where: { status: { in: ["ACTIVE", "TRIAL"] } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      guardianEmail: true,
      status: true,
      householdId: true,
      household: { select: { id: true, name: true, contactEmail: true } },
    },
  });
  if (students.length === 0) return [];

  const studentIds = students.map((student) => student.id);
  const householdIds = [
    ...new Set(
      students
        .map((student) => student.householdId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const now = new Date();
  const [directLinks, householdLinks, invites] = await Promise.all([
    prisma.learnerAccountStudent.findMany({
      where: { studentId: { in: studentIds } },
      orderBy: { createdAt: "asc" },
      select: {
        studentId: true,
        relationship: true,
        account: {
          select: { id: true, email: true, name: true, disabled: true },
        },
      },
    }),
    householdIds.length > 0
      ? prisma.learnerAccountHousehold.findMany({
          where: { householdId: { in: householdIds } },
          orderBy: { createdAt: "asc" },
          select: {
            householdId: true,
            account: {
              select: { id: true, email: true, name: true, disabled: true },
            },
          },
        })
      : Promise.resolve([]),
    prisma.learnerInvite.findMany({
      where: {
        acceptedAt: null,
        expiresAt: { gt: now },
        OR: [
          { studentId: { in: studentIds } },
          ...(householdIds.length > 0
            ? [{ householdId: { in: householdIds } }]
            : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        expiresAt: true,
        studentId: true,
        householdId: true,
      },
    }),
  ]);

  const directAccountsByStudent = new Map<
    string,
    LearnerAccessSummary["accounts"]
  >();
  for (const link of directLinks) {
    const accounts = directAccountsByStudent.get(link.studentId) ?? [];
    accounts.push({ ...link.account, relationship: link.relationship });
    directAccountsByStudent.set(link.studentId, accounts);
  }

  const householdAccounts = new Map<string, LearnerAccessSummary["accounts"]>();
  for (const link of householdLinks) {
    const accounts = householdAccounts.get(link.householdId) ?? [];
    accounts.push({ ...link.account, relationship: "GUARDIAN" });
    householdAccounts.set(link.householdId, accounts);
  }

  return students.map((student) => {
    const accountsById = new Map<
      string,
      LearnerAccessSummary["accounts"][number]
    >();
    for (const account of directAccountsByStudent.get(student.id) ?? []) {
      accountsById.set(account.id, account);
    }
    for (const account of student.householdId
      ? (householdAccounts.get(student.householdId) ?? [])
      : []) {
      if (!accountsById.has(account.id)) accountsById.set(account.id, account);
    }
    const pendingInvite =
      invites.find(
        (invite) =>
          invite.studentId === student.id ||
          (student.householdId !== null &&
            invite.householdId === student.householdId),
      ) ?? null;
    return {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      email: student.email,
      guardianEmail: student.guardianEmail,
      status: student.status === "TRIAL" ? "TRIAL" : "ACTIVE",
      household: student.household,
      accounts: [...accountsById.values()],
      pendingInvite,
    };
  });
}

// --------------- one-time tokens ---------------

export async function createLearnerMagicToken(
  accountId: string,
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateAccessToken();
  const expiresAt = new Date(
    Date.now() + LEARNER_MAGIC_LINK_TTL_MINUTES * 60 * 1000,
  );
  await prisma.learnerSignInToken.create({
    data: { accountId, tokenHash: hashToken(rawToken), expiresAt },
  });
  return { rawToken, expiresAt };
}

export async function consumeLearnerMagicToken(
  rawToken: string,
): Promise<LearnerAccountRecord | null> {
  if (!rawToken) return null;
  const now = new Date();
  const token = await prisma.learnerSignInToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: { id: true, accountId: true, usedAt: true, expiresAt: true },
  });
  if (!token || token.usedAt || token.expiresAt < now) return null;

  const consumed = await prisma.learnerSignInToken.updateMany({
    where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (consumed.count !== 1) return null;

  return getLearnerAccountById(token.accountId);
}

export async function createLearnerResetToken(
  accountId: string,
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateAccessToken();
  const expiresAt = new Date(
    Date.now() + LEARNER_PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
  );
  await prisma.learnerPasswordResetToken.create({
    data: { accountId, tokenHash: hashToken(rawToken), expiresAt },
  });
  return { rawToken, expiresAt };
}

export async function consumeLearnerResetToken(
  rawToken: string,
): Promise<LearnerAccountRecord | null> {
  if (!rawToken) return null;
  const now = new Date();
  const token = await prisma.learnerPasswordResetToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    select: { id: true, accountId: true, usedAt: true, expiresAt: true },
  });
  if (!token || token.usedAt || token.expiresAt < now) return null;

  const consumed = await prisma.learnerPasswordResetToken.updateMany({
    where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (consumed.count !== 1) return null;

  return getLearnerAccountById(token.accountId);
}

// --------------- SSO ---------------

export type LearnerSsoSignIn = {
  provider: SsoProviderKey;
  providerId: string;
  email: string | null | undefined;
  name: string | null | undefined;
  emailVerified?: boolean;
};

// Resolve an SSO sign-in to a learner account. Existing identity → existing
// email → pending invite. Unknown emails are denied: unlike staff SSO there is
// no just-in-time provisioning, because an account grants access to a
// student's records.
const SSO_ACCOUNT_SELECT = {
  id: true,
  email: true,
  name: true,
  passwordHash: true,
  disabled: true,
  sessionVersion: true,
  lastLoginAt: true,
} as const;

export async function resolveSsoLearner({
  provider,
  providerId,
  email,
  name,
  emailVerified,
}: LearnerSsoSignIn): Promise<LearnerAccountRecord | null> {
  const existing = await prisma.learnerSsoIdentity.findUnique({
    where: { provider_providerId: { provider, providerId } },
    select: { account: { select: SSO_ACCOUNT_SELECT } },
  });
  if (existing) {
    if (existing.account.disabled) return null;
    await acceptPendingInvitesForEmail(
      existing.account.email,
      existing.account.id,
    );
    return existing.account;
  }

  if (emailVerified !== true) return null;

  const normalizedEmail = email ? normalizeLearnerEmail(email) : "";
  if (!normalizedEmail) return null;

  const byEmail = await findLearnerAccountByEmail(normalizedEmail);
  if (byEmail) {
    if (byEmail.disabled) return null;
    if (!(await linkLearnerSsoIdentity(byEmail.id, provider, providerId))) {
      return null;
    }
    await acceptPendingInvitesForEmail(normalizedEmail, byEmail.id);
    return byEmail;
  }

  const now = new Date();
  try {
    const created = await prisma.$transaction(
      async (
        tx,
      ): Promise<
        | { kind: "created" | "existing"; account: LearnerAccountRecord }
        | { kind: "disabled" }
        | null
      > => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "learner_invites"
          WHERE "email" = ${normalizedEmail}
            AND "acceptedAt" IS NULL
            AND "expiresAt" > ${now}
          FOR UPDATE
        `;
        if (locked.length === 0) return null;

        const existingAccount = await tx.learnerAccount.findUnique({
          where: { email: normalizedEmail },
          select: SSO_ACCOUNT_SELECT,
        });
        if (existingAccount) {
          if (existingAccount.disabled) return { kind: "disabled" };
          await tx.learnerSsoIdentity.create({
            data: { accountId: existingAccount.id, provider, providerId },
          });
          await acceptPendingInvitesInTransaction(
            tx,
            normalizedEmail,
            existingAccount.id,
            now,
          );
          return { kind: "existing", account: existingAccount };
        }

        const account = await tx.learnerAccount.create({
          data: {
            email: normalizedEmail,
            name: name?.trim() || null,
            passwordHash: null,
          },
          select: SSO_ACCOUNT_SELECT,
        });
        await tx.learnerSsoIdentity.create({
          data: { accountId: account.id, provider, providerId },
        });
        await acceptPendingInvitesInTransaction(
          tx,
          normalizedEmail,
          account.id,
          now,
        );
        return { kind: "created", account };
      },
    );
    if (!created || created.kind === "disabled") return null;
    return created.account;
  } catch (error: unknown) {
    if (!isPrismaUniqueError(error)) throw error;
    const byIdentity = await prisma.learnerSsoIdentity.findUnique({
      where: { provider_providerId: { provider, providerId } },
      select: { account: { select: SSO_ACCOUNT_SELECT } },
    });
    if (byIdentity) {
      if (byIdentity.account.disabled) return null;
      await acceptPendingInvitesForEmail(
        byIdentity.account.email,
        byIdentity.account.id,
      );
      return byIdentity.account;
    }
    const raced = await findLearnerAccountByEmail(normalizedEmail);
    if (!raced || raced.disabled) return null;
    if (!(await linkLearnerSsoIdentity(raced.id, provider, providerId))) {
      return null;
    }
    await acceptPendingInvitesForEmail(normalizedEmail, raced.id);
    return raced;
  }
}

async function linkLearnerSsoIdentity(
  accountId: string,
  provider: SsoProviderKey,
  providerId: string,
): Promise<boolean> {
  try {
    await prisma.learnerSsoIdentity.create({
      data: { accountId, provider, providerId },
    });
    return true;
  } catch {
    // A concurrent first sign-in may have linked the same identity already.
    // If it belongs to a different account, the sign-in is denied.
    const existing = await prisma.learnerSsoIdentity.findUnique({
      where: { provider_providerId: { provider, providerId } },
      select: { accountId: true },
    });
    return existing?.accountId === accountId;
  }
}
