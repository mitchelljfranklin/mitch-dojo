import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createHousehold, deleteHousehold } from "@/lib/db/households";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import {
  acceptLearnerInvite,
  acceptLearnerInviteWithNewAccount,
  accountCanAccessStudent,
  consumeLearnerMagicToken,
  consumeLearnerResetToken,
  createLearnerAccount,
  createLearnerInvite,
  createLearnerMagicToken,
  createLearnerResetToken,
  deleteLearnerAccount,
  findLearnerAccountByEmail,
  findLearnerInviteByToken,
  getHouseholdsLearnerAccess,
  getLearnerAccountScope,
  getLearnerInviteTarget,
  getStudentLearnerAccess,
  listAccessibleStudents,
  listLearnerAccessOverview,
  resolveSsoLearner,
  revokeLearnerInvite,
  setLearnerAccountDisabled,
  setLearnerPassword,
  verifyLearnerCredentials,
} from "@/lib/db/learners";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let disciplineId: string;
let householdId: string;
let studentAId: string;
let studentBId: string;

const familyEmail = `family-${suffix}@example.com`;
const studentAEmail = `alice-${suffix}@example.com`;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Learners Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 90,
  });
  locationId = location.id;
  const discipline = await createDiscipline(`Learners Karate ${suffix}`);
  disciplineId = discipline.id;
  householdId = await createHousehold({
    name: `Learner Family ${suffix}`,
    contactName: "Family Contact",
    contactEmail: familyEmail,
    contactPhone: null,
    notes: null,
  });

  studentAId = await createStudent({
    firstName: "Alice",
    lastName: `Learner${suffix}`,
    email: studentAEmail,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    notes: null,
    status: "ACTIVE",
    householdId,
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [disciplineId],
  });

  studentBId = await createStudent({
    firstName: "Bobby",
    lastName: `Learner${suffix}`,
    email: `bobby-${suffix}@example.com`,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    notes: null,
    status: "ACTIVE",
    householdId,
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [disciplineId],
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.learnerInvite
    .deleteMany({ where: { email: { contains: suffix } } })
    .catch(() => undefined);
  await prisma.learnerAccount
    .deleteMany({ where: { email: { contains: suffix } } })
    .catch(() => undefined);
  if (studentAId) await deleteStudent(studentAId).catch(() => undefined);
  if (studentBId) await deleteStudent(studentBId).catch(() => undefined);
  if (householdId) await deleteHousehold(householdId).catch(() => undefined);
  await deleteDiscipline(disciplineId).catch(() => undefined);
  await deleteLocation(locationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("learner accounts", () => {
  it("invites a student, links the account, and grants access", async () => {
    const invite = await createLearnerInvite({
      email: studentAEmail,
      name: "Alice Learner",
      studentId: studentAId,
      createdById: null,
    });
    const details = await findLearnerInviteByToken(invite.rawToken);
    expect(details?.studentName).toContain("Alice");

    const account = await createLearnerAccount({
      email: studentAEmail,
      name: "Alice Learner",
      password: "correct-horse-battery",
    });
    expect(await acceptLearnerInvite(invite.rawToken, account.id)).toBe(true);
    expect(await accountCanAccessStudent(account.id, studentAId)).toBe(true);
    expect(await accountCanAccessStudent(account.id, studentBId)).toBe(false);

    const students = await listAccessibleStudents(account.id);
    expect(students.map((student) => student.id)).toEqual([studentAId]);

    const summary = await getStudentLearnerAccess(studentAId);
    expect(summary.accounts.map((row) => row.email)).toContain(studentAEmail);

    expect(
      await verifyLearnerCredentials(studentAEmail, "correct-horse-battery"),
    ).not.toBeNull();
    expect(
      await verifyLearnerCredentials(studentAEmail, "wrong-password"),
    ).toBeNull();
  });

  it("accepts an invite and creates its account atomically", async () => {
    const email = `atomic-${suffix}@example.com`;
    const invite = await createLearnerInvite({
      email,
      name: "Atomic Member",
      studentId: studentAId,
      createdById: null,
    });

    const result = await acceptLearnerInviteWithNewAccount({
      rawToken: invite.rawToken,
      name: "Atomic Member",
      password: "correct-horse-battery",
    });
    expect(result.outcome).toBe("accepted");
    if (result.outcome !== "accepted") return;
    expect(await accountCanAccessStudent(result.account.id, studentAId)).toBe(
      true,
    );
    expect(
      await verifyLearnerCredentials(email, "correct-horse-battery"),
    ).not.toBeNull();
    const storedInvite = await findLearnerInviteByToken(invite.rawToken);
    expect(storedInvite?.acceptedAt).not.toBeNull();

    // Replaying the same invite does not create or link anything else.
    expect(
      await acceptLearnerInviteWithNewAccount({
        rawToken: invite.rawToken,
        name: "Replay",
        password: "correct-horse-battery",
      }),
    ).toEqual({ outcome: "expired" });
    expect(await prisma.learnerAccount.count({ where: { email } })).toBe(1);
  });

  it("rolls back the new account when the invite is expired or already used", async () => {
    const email = `expired-atomic-${suffix}@example.com`;
    const invite = await createLearnerInvite({
      email,
      studentId: studentAId,
      createdById: null,
    });
    await prisma.learnerInvite.update({
      where: { id: invite.inviteId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    expect(
      await acceptLearnerInviteWithNewAccount({
        rawToken: invite.rawToken,
        name: "Expired",
        password: "correct-horse-battery",
      }),
    ).toEqual({ outcome: "expired" });
    expect(await findLearnerAccountByEmail(email)).toBeNull();

    const existingEmail = `exists-atomic-${suffix}@example.com`;
    await createLearnerAccount({
      email: existingEmail,
      name: "Existing",
      password: "correct-horse-battery",
    });
    const secondInvite = await createLearnerInvite({
      email: existingEmail,
      studentId: studentAId,
      createdById: null,
    });
    expect(
      await acceptLearnerInviteWithNewAccount({
        rawToken: secondInvite.rawToken,
        name: "Duplicate",
        password: "correct-horse-battery",
      }),
    ).toEqual({ outcome: "account_exists" });
    const stillPending = await findLearnerInviteByToken(secondInvite.rawToken);
    expect(stillPending?.acceptedAt).toBeNull();
  });

  it("marks an invite single-use when accepting with an existing account", async () => {
    const email = `single-use-${suffix}@example.com`;
    const invite = await createLearnerInvite({
      email,
      studentId: studentBId,
      createdById: null,
    });
    const account = await createLearnerAccount({
      email,
      name: "Single Use",
      password: "correct-horse-battery",
    });
    expect(await acceptLearnerInvite(invite.rawToken, account.id)).toBe(true);
    expect(await acceptLearnerInvite(invite.rawToken, account.id)).toBe(false);
    expect(
      await prisma.learnerAccountStudent.count({
        where: { accountId: account.id },
      }),
    ).toBe(1);
  });

  it("lets only one concurrent new-account acceptance win per invite", async () => {
    const email = `race-invite-${suffix}@example.com`;
    const invite = await createLearnerInvite({
      email,
      studentId: studentAId,
      createdById: null,
    });
    const results = await Promise.all([
      acceptLearnerInviteWithNewAccount({
        rawToken: invite.rawToken,
        name: "First",
        password: "correct-horse-battery",
      }),
      acceptLearnerInviteWithNewAccount({
        rawToken: invite.rawToken,
        name: "Second",
        password: "correct-horse-battery",
      }),
    ]);
    const outcomes = results.map((result) => result.outcome).sort();
    expect(outcomes).toEqual(["accepted", "expired"]);
    expect(await prisma.learnerAccount.count({ where: { email } })).toBe(1);
    const stored = await findLearnerInviteByToken(invite.rawToken);
    expect(stored?.acceptedAt).not.toBeNull();
  });

  it("rolls back a claimed invite when a concurrent account email wins", async () => {
    const email = `race-account-${suffix}@example.com`;
    const firstInvite = await createLearnerInvite({
      email,
      studentId: studentAId,
      createdById: null,
    });
    const secondInvite = await createLearnerInvite({
      email,
      studentId: studentBId,
      createdById: null,
    });
    const results = await Promise.all([
      acceptLearnerInviteWithNewAccount({
        rawToken: firstInvite.rawToken,
        name: "First",
        password: "correct-horse-battery",
      }),
      acceptLearnerInviteWithNewAccount({
        rawToken: secondInvite.rawToken,
        name: "Second",
        password: "correct-horse-battery",
      }),
    ]);
    expect(results.map((result) => result.outcome).sort()).toEqual([
      "accepted",
      "account_exists",
    ]);
    const accounts = await prisma.learnerAccount.findMany({
      where: { email },
      select: { id: true },
    });
    expect(accounts).toHaveLength(1);
    const invites = await Promise.all([
      findLearnerInviteByToken(firstInvite.rawToken),
      findLearnerInviteByToken(secondInvite.rawToken),
    ]);
    expect(invites.filter((row) => row?.acceptedAt !== null)).toHaveLength(1);
  });

  it("accepts pending invites for an existing linked SSO identity on retry", async () => {
    const email = `sso-retry-${suffix}@example.com`;
    const providerId = `google-retry-${suffix}`;
    const existing = await createLearnerAccount({
      email,
      name: "Existing SSO",
      password: "correct-horse-battery",
    });
    await prisma.learnerSsoIdentity.create({
      data: { accountId: existing.id, provider: "google", providerId },
    });
    const invite = await createLearnerInvite({
      email,
      studentId: studentBId,
      createdById: null,
    });
    const resolved = await resolveSsoLearner({
      provider: "google",
      providerId,
      email,
      name: "Existing SSO",
      emailVerified: true,
    });
    expect(resolved?.id).toBe(existing.id);
    expect(
      (await findLearnerInviteByToken(invite.rawToken))?.acceptedAt,
    ).not.toBeNull();
    expect(await accountCanAccessStudent(existing.id, studentBId)).toBe(true);
  });

  it("keeps one account when concurrent first SSO sign-ins race", async () => {
    const email = `sso-race-${suffix}@example.com`;
    const providerId = `google-race-${suffix}`;
    const invite = await createLearnerInvite({
      email,
      studentId: studentBId,
      createdById: null,
    });
    const results = await Promise.all([
      resolveSsoLearner({
        provider: "google",
        providerId,
        email,
        name: "SSO Race",
        emailVerified: true,
      }),
      resolveSsoLearner({
        provider: "google",
        providerId,
        email,
        name: "SSO Race",
        emailVerified: true,
      }),
    ]);
    const accounts = results.filter((account) => account !== null);
    expect(accounts.length).toBeGreaterThanOrEqual(1);
    expect(accounts.every((account) => account.email === email)).toBe(true);
    expect(await prisma.learnerAccount.count({ where: { email } })).toBe(1);
    expect(
      (await findLearnerInviteByToken(invite.rawToken))?.acceptedAt,
    ).not.toBeNull();
  });

  it("links a household account to every sibling", async () => {
    const invite = await createLearnerInvite({
      email: familyEmail,
      name: "Family Contact",
      householdId,
      createdById: null,
    });
    const account = await createLearnerAccount({
      email: familyEmail,
      name: "Family Contact",
      password: "correct-horse-battery",
    });
    expect(await acceptLearnerInvite(invite.rawToken, account.id)).toBe(true);

    const students = await listAccessibleStudents(account.id);
    expect(students.map((student) => student.id).sort()).toEqual(
      [studentAId, studentBId].sort(),
    );
    expect(await accountCanAccessStudent(account.id, studentBId)).toBe(true);

    const summary = (await getHouseholdsLearnerAccess([householdId])).get(
      householdId,
    ) ?? {
      accounts: [],
      pendingInvite: null,
    };
    expect(summary.accounts.map((row) => row.email)).toContain(familyEmail);
  });

  it("summarises the learner account scope with household names and relationships", async () => {
    const directAccount = await findLearnerAccountByEmail(studentAEmail);
    const householdAccount = await findLearnerAccountByEmail(familyEmail);
    expect(directAccount).not.toBeNull();
    expect(householdAccount).not.toBeNull();

    const directScope = await getLearnerAccountScope(directAccount!.id);
    expect(directScope.householdNames).toEqual([]);
    expect(directScope.students).toEqual([
      expect.objectContaining({
        id: studentAId,
        firstName: "Alice",
        relationship: "SELF",
        viaHousehold: false,
      }),
    ]);

    const householdScope = await getLearnerAccountScope(householdAccount!.id);
    expect(householdScope.householdNames).toEqual([`Learner Family ${suffix}`]);
    expect(householdScope.students).toHaveLength(2);
    expect(
      householdScope.students.map((student) => ({
        id: student.id,
        relationship: student.relationship,
        viaHousehold: student.viaHousehold,
      })),
    ).toEqual(
      expect.arrayContaining([
        { id: studentAId, relationship: "GUARDIAN", viaHousehold: true },
        { id: studentBId, relationship: "GUARDIAN", viaHousehold: true },
      ]),
    );

    // Linking the direct account to the household too must not duplicate the
    // student; the direct relationship is preserved and viaHousehold is true.
    await prisma.learnerAccountHousehold.create({
      data: { accountId: directAccount!.id, householdId },
    });
    try {
      const combined = await getLearnerAccountScope(directAccount!.id);
      expect(combined.students.filter((s) => s.id === studentAId)).toHaveLength(
        1,
      );
      const alice = combined.students.find((s) => s.id === studentAId);
      expect(alice).toMatchObject({
        relationship: "SELF",
        viaHousehold: true,
      });
      expect(combined.students.some((s) => s.id === studentBId)).toBe(true);
    } finally {
      await prisma.learnerAccountHousehold.deleteMany({
        where: { accountId: directAccount!.id, householdId },
      });
    }
  });

  it("consumes magic-link and reset tokens exactly once", async () => {
    const account = await findLearnerAccountByEmail(studentAEmail);
    expect(account).not.toBeNull();

    const magic = await createLearnerMagicToken(account!.id);
    expect((await consumeLearnerMagicToken(magic.rawToken))?.id).toBe(
      account!.id,
    );
    expect(await consumeLearnerMagicToken(magic.rawToken)).toBeNull();

    const reset = await createLearnerResetToken(account!.id);
    expect((await consumeLearnerResetToken(reset.rawToken))?.id).toBe(
      account!.id,
    );
    expect(await consumeLearnerResetToken(reset.rawToken)).toBeNull();

    const versionBefore = (await findLearnerAccountByEmail(studentAEmail))!
      .sessionVersion;
    await setLearnerPassword(account!.id, "new-password-1234");
    expect(
      await verifyLearnerCredentials(studentAEmail, "new-password-1234"),
    ).not.toBeNull();
    expect(
      (await findLearnerAccountByEmail(studentAEmail))?.sessionVersion,
    ).toBe(versionBefore + 1);

    // A password change invalidates any outstanding one-time links.
    const pendingMagic = await createLearnerMagicToken(account!.id);
    const pendingReset = await createLearnerResetToken(account!.id);
    await setLearnerPassword(account!.id, "another-password-1234");
    expect(await consumeLearnerMagicToken(pendingMagic.rawToken)).toBeNull();
    expect(await consumeLearnerResetToken(pendingReset.rawToken)).toBeNull();
    expect(
      (await findLearnerAccountByEmail(studentAEmail))?.sessionVersion,
    ).toBe(versionBefore + 2);
  });

  it("deletes a learner account with its links and tokens", async () => {
    const email = `delete-${suffix}@example.com`;
    const unrelated = await prisma.student.create({
      data: {
        firstName: "Unrelated",
        lastName: `Delete${suffix}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const expiresAt = new Date(Date.now() + 86_400_000);
    const [studentToken, childToken, householdToken, unrelatedToken] =
      await Promise.all([
        prisma.portalToken.create({
          data: {
            studentId: studentAId,
            tokenHash: `delete-student-${suffix}`,
            expiresAt,
          },
        }),
        prisma.portalToken.create({
          data: {
            studentId: studentBId,
            tokenHash: `delete-child-${suffix}`,
            expiresAt,
          },
        }),
        prisma.portalToken.create({
          data: {
            householdId,
            tokenHash: `delete-household-${suffix}`,
            expiresAt,
          },
        }),
        prisma.portalToken.create({
          data: {
            studentId: unrelated.id,
            tokenHash: `delete-unrelated-${suffix}`,
            expiresAt,
          },
        }),
      ]);
    try {
      const account = await createLearnerAccount({
        email,
        name: "Delete me",
      });
      await prisma.learnerAccountStudent.create({
        data: { accountId: account.id, studentId: studentAId },
      });
      await prisma.learnerAccountHousehold.create({
        data: { accountId: account.id, householdId },
      });
      await createLearnerMagicToken(account.id);

      expect(await deleteLearnerAccount(account.id)).toBe(email);
      expect(await findLearnerAccountByEmail(email)).toBeNull();
      expect(
        await prisma.learnerAccountStudent.count({
          where: { accountId: account.id },
        }),
      ).toBe(0);
      expect(
        await prisma.learnerSignInToken.count({
          where: { accountId: account.id },
        }),
      ).toBe(0);
      for (const token of [studentToken, childToken, householdToken]) {
        expect(
          await prisma.portalToken.findUnique({ where: { id: token.id } }),
        ).toBeNull();
      }
      expect(
        await prisma.portalToken.findUnique({
          where: { id: unrelatedToken.id },
        }),
      ).not.toBeNull();
    } finally {
      await prisma.student.deleteMany({ where: { id: unrelated.id } });
    }
  });

  it("revokes all accessible portal tokens and sessions when a learner account is disabled", async () => {
    const directEmail = `disable-direct-${suffix}@example.com`;
    const householdEmail = `disable-household-${suffix}@example.com`;
    const unrelated = await prisma.student.create({
      data: {
        firstName: "Unrelated",
        lastName: `Disable${suffix}`,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    const expiresAt = new Date(Date.now() + 86_400_000);
    const tokens = await Promise.all([
      prisma.portalToken.create({
        data: {
          studentId: studentAId,
          tokenHash: `disable-direct-student-${suffix}`,
          expiresAt,
        },
      }),
      prisma.portalToken.create({
        data: {
          studentId: studentBId,
          tokenHash: `disable-direct-child-${suffix}`,
          expiresAt,
        },
      }),
      prisma.portalToken.create({
        data: {
          householdId,
          tokenHash: `disable-direct-household-${suffix}`,
          expiresAt,
        },
      }),
      prisma.portalToken.create({
        data: {
          studentId: unrelated.id,
          tokenHash: `disable-unrelated-${suffix}`,
          expiresAt,
        },
      }),
    ]);
    const [
      directStudentToken,
      directChildToken,
      directHouseholdToken,
      unrelatedToken,
    ] = tokens;

    try {
      const directAccount = await createLearnerAccount({
        email: directEmail,
        name: "Direct Disable",
      });
      await prisma.learnerAccountStudent.create({
        data: { accountId: directAccount.id, studentId: studentAId },
      });
      const directVersion = directAccount.sessionVersion;
      expect(await setLearnerAccountDisabled(directAccount.id, true)).toEqual({
        email: directEmail,
      });
      const storedDirect = await findLearnerAccountByEmail(directEmail);
      expect(storedDirect?.disabled).toBe(true);
      expect(storedDirect?.sessionVersion).toBe(directVersion + 1);
      for (const token of [
        directStudentToken,
        directChildToken,
        directHouseholdToken,
      ]) {
        expect(
          await prisma.portalToken.findUnique({ where: { id: token.id } }),
        ).toBeNull();
      }
      expect(
        await prisma.portalToken.findUnique({
          where: { id: unrelatedToken.id },
        }),
      ).not.toBeNull();

      const householdAccount = await createLearnerAccount({
        email: householdEmail,
        name: "Household Disable",
      });
      await prisma.learnerAccountHousehold.create({
        data: { accountId: householdAccount.id, householdId },
      });
      const [householdStudentToken, householdChildToken, householdToken] =
        await Promise.all([
          prisma.portalToken.create({
            data: {
              studentId: studentAId,
              tokenHash: `disable-household-student-${suffix}`,
              expiresAt,
            },
          }),
          prisma.portalToken.create({
            data: {
              studentId: studentBId,
              tokenHash: `disable-household-child-${suffix}`,
              expiresAt,
            },
          }),
          prisma.portalToken.create({
            data: {
              householdId,
              tokenHash: `disable-household-household-${suffix}`,
              expiresAt,
            },
          }),
        ]);
      for (const token of [
        householdStudentToken,
        householdChildToken,
        householdToken,
      ]) {
        expect(
          await prisma.portalToken.findUnique({ where: { id: token.id } }),
        ).not.toBeNull();
      }
      expect(
        await setLearnerAccountDisabled(householdAccount.id, true),
      ).toEqual({ email: householdEmail });
      for (const token of [
        householdStudentToken,
        householdChildToken,
        householdToken,
      ]) {
        expect(
          await prisma.portalToken.findUnique({ where: { id: token.id } }),
        ).toBeNull();
      }
      expect(
        await prisma.portalToken.findUnique({
          where: { id: unrelatedToken.id },
        }),
      ).not.toBeNull();

      expect(await setLearnerAccountDisabled(directAccount.id, false)).toEqual({
        email: directEmail,
      });
      expect(
        await setLearnerAccountDisabled(householdAccount.id, false),
      ).toEqual({ email: householdEmail });
      expect((await findLearnerAccountByEmail(directEmail))?.disabled).toBe(
        false,
      );
      expect((await findLearnerAccountByEmail(householdEmail))?.disabled).toBe(
        false,
      );
      for (const token of [
        directStudentToken,
        directChildToken,
        directHouseholdToken,
        householdStudentToken,
        householdChildToken,
        householdToken,
      ]) {
        expect(
          await prisma.portalToken.findUnique({ where: { id: token.id } }),
        ).toBeNull();
      }
      expect(
        await setLearnerAccountDisabled("missing-account", true),
      ).toBeNull();
    } finally {
      await prisma.student.deleteMany({ where: { id: unrelated.id } });
    }
  });

  it("replaces an older pending invite for the same scope even when the recipient changes", async () => {
    const first = await createLearnerInvite({
      email: `resend-${suffix}@example.com`,
      studentId: studentAId,
      createdById: null,
    });
    const second = await createLearnerInvite({
      email: `resend-other-${suffix}@example.com`,
      studentId: studentAId,
      createdById: null,
    });

    expect(await findLearnerInviteByToken(first.rawToken)).toBeNull();
    expect(await findLearnerInviteByToken(second.rawToken)).not.toBeNull();
    expect(
      await prisma.learnerInvite.count({
        where: { studentId: studentAId, acceptedAt: null },
      }),
    ).toBe(1);
  });

  it("revokes a pending invite once and returns its email snapshot", async () => {
    const email = `revoke-${suffix}@example.com`;
    const invite = await createLearnerInvite({
      email,
      studentId: studentAId,
      createdById: null,
    });
    expect(await revokeLearnerInvite(invite.inviteId)).toEqual({ email });
    expect(await revokeLearnerInvite(invite.inviteId)).toBeNull();
  });

  it("builds invite recipient choices for student and household scopes", async () => {
    const email = `choices-${suffix}@example.com`;
    const guardianEmail = `choices-guardian-${suffix}@example.com`;
    const student = await prisma.student.create({
      data: {
        firstName: "Choice",
        lastName: "Kid",
        email,
        guardianName: "Guardian Choice",
        guardianEmail,
        status: "ACTIVE",
      },
      select: { id: true },
    });
    try {
      const target = await getLearnerInviteTarget({ studentId: student.id });
      expect(target).toEqual({
        scope: "student",
        scopeLabel: "Choice Kid",
        recipients: [
          {
            value: "guardian",
            kind: "guardian",
            email: guardianEmail,
            name: "Guardian Choice",
          },
          {
            value: "student",
            kind: "student",
            email,
            name: "Choice Kid",
          },
        ],
      });

      const householdTarget = await getLearnerInviteTarget({ householdId });
      expect(householdTarget?.scope).toBe("household");
      expect(householdTarget?.scopeLabel).toBe(`Learner Family ${suffix}`);
      expect(householdTarget?.recipients[0]).toMatchObject({
        value: "household-contact",
        kind: "household",
        email: familyEmail,
      });
      expect(
        householdTarget?.recipients.map((recipient) => recipient.email),
      ).toContain(studentAEmail);
      expect(
        householdTarget?.recipients.find(
          (recipient) => recipient.email === studentAEmail,
        )?.value,
      ).toBe(`student-${studentAId}`);
    } finally {
      await prisma.student.delete({ where: { id: student.id } });
    }
    expect(
      await getLearnerInviteTarget({ studentId: studentAId, householdId }),
    ).toBeNull();
  });

  it("lists active and trial students with household scope and pending invites", async () => {
    const email = `overview-${suffix}@example.com`;
    await createLearnerInvite({
      email,
      name: "Overview Invite",
      studentId: studentBId,
      createdById: null,
    });

    const rows = await listLearnerAccessOverview();
    const row = rows.find((candidate) => candidate.id === studentBId);
    expect(row).toMatchObject({
      firstName: "Bobby",
      household: { id: householdId, name: `Learner Family ${suffix}` },
      pendingInvite: { email },
    });
    expect(row?.accounts.map((account) => account.email)).toContain(
      familyEmail,
    );
    expect(
      row?.accounts.find((account) => account.email === familyEmail)
        ?.relationship,
    ).toBe("GUARDIAN");
    expect(row?.household?.contactEmail).toBe(familyEmail);

    // Expired invites are ignored, and inactive students are omitted.
    const expiredInvite = await prisma.learnerInvite.findFirst({
      where: { email, studentId: studentBId },
      select: { id: true },
    });
    await prisma.learnerInvite.update({
      where: { id: expiredInvite!.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const inactive = await prisma.student.create({
      data: {
        firstName: "Inactive",
        lastName: `Overview${suffix}`,
        status: "INACTIVE",
      },
      select: { id: true },
    });
    try {
      const afterExpiry = await listLearnerAccessOverview();
      expect(
        afterExpiry.some((candidate) => candidate.id === inactive.id),
      ).toBe(false);
      expect(
        afterExpiry.find((candidate) => candidate.id === studentBId)
          ?.pendingInvite,
      ).toBeNull();
    } finally {
      await prisma.student
        .delete({ where: { id: inactive.id } })
        .catch(() => undefined);
    }
  });

  it("resolves SSO only for an existing account or a pending invite", async () => {
    expect(
      await resolveSsoLearner({
        provider: "google",
        providerId: `unknown-${suffix}`,
        email: `nobody-${suffix}@example.com`,
        name: "Nobody",
        emailVerified: true,
      }),
    ).toBeNull();

    const ssoEmail = `sso-${suffix}@example.com`;
    const invite = await createLearnerInvite({
      email: ssoEmail,
      studentId: studentBId,
      createdById: null,
    });
    const secondInvite = await createLearnerInvite({
      email: ssoEmail,
      studentId: studentAId,
      createdById: null,
    });

    const account = await resolveSsoLearner({
      provider: "google",
      providerId: `google-${suffix}`,
      email: ssoEmail,
      name: "SSO Learner",
      emailVerified: true,
    });
    expect(account?.email).toBe(ssoEmail);
    expect(await accountCanAccessStudent(account!.id, studentBId)).toBe(true);
    expect(await accountCanAccessStudent(account!.id, studentAId)).toBe(true);
    expect(
      (await findLearnerInviteByToken(invite.rawToken))?.acceptedAt,
    ).not.toBeNull();
    expect(
      (await findLearnerInviteByToken(secondInvite.rawToken))?.acceptedAt,
    ).not.toBeNull();

    const again = await resolveSsoLearner({
      provider: "google",
      providerId: `google-${suffix}`,
      email: ssoEmail,
      name: "SSO Learner",
      emailVerified: true,
    });
    expect(again?.id).toBe(account!.id);

    const linkedWithoutClaim = await resolveSsoLearner({
      provider: "google",
      providerId: `google-${suffix}`,
      email: ssoEmail,
      name: "SSO Learner",
    });
    expect(linkedWithoutClaim?.id).toBe(account!.id);

    expect(
      await resolveSsoLearner({
        provider: "google",
        providerId: `unverified-${suffix}`,
        email: ssoEmail,
        name: "SSO Learner",
        emailVerified: false,
      }),
    ).toBeNull();

    expect(
      await resolveSsoLearner({
        provider: "google",
        providerId: `missing-claim-${suffix}`,
        email: ssoEmail,
        name: "SSO Learner",
      }),
    ).toBeNull();

    const missingClaimEmail = `sso-missing-invite-${suffix}@example.com`;
    await createLearnerInvite({
      email: missingClaimEmail,
      studentId: studentBId,
      createdById: null,
    });
    expect(
      await resolveSsoLearner({
        provider: "google",
        providerId: `missing-invite-${suffix}`,
        email: missingClaimEmail,
        name: "Unverified Invite",
      }),
    ).toBeNull();
    expect(await findLearnerAccountByEmail(missingClaimEmail)).toBeNull();
  });
});
