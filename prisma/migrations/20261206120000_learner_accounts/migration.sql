-- Learner identities for the learning portal. Accounts are invite-only;
-- learner identities are deliberately separate from staff User/SsoIdentity.
CREATE TYPE "LearnerRelationship" AS ENUM ('SELF', 'GUARDIAN');

CREATE TABLE "learner_accounts" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT,
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learner_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learner_account_students" (
    "accountId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "relationship" "LearnerRelationship" NOT NULL DEFAULT 'SELF',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_account_students_pkey" PRIMARY KEY ("accountId", "studentId")
);

CREATE TABLE "learner_account_households" (
    "accountId" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_account_households_pkey" PRIMARY KEY ("accountId", "householdId")
);

CREATE TABLE "learner_sso_identities" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_sso_identities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learner_invites" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "studentId" TEXT,
    "householdId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedAccountId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_invites_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learner_sign_in_tokens" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_sign_in_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learner_password_reset_tokens" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_password_reset_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learner_accounts_email_key" ON "learner_accounts"("email");
CREATE INDEX "learner_account_students_studentId_idx" ON "learner_account_students"("studentId");
CREATE INDEX "learner_account_households_householdId_idx" ON "learner_account_households"("householdId");
CREATE UNIQUE INDEX "learner_sso_identities_provider_providerId_key" ON "learner_sso_identities"("provider", "providerId");
CREATE INDEX "learner_sso_identities_accountId_idx" ON "learner_sso_identities"("accountId");
CREATE INDEX "learner_invites_email_idx" ON "learner_invites"("email");
CREATE INDEX "learner_invites_studentId_idx" ON "learner_invites"("studentId");
CREATE INDEX "learner_invites_householdId_idx" ON "learner_invites"("householdId");
CREATE INDEX "learner_invites_expiresAt_idx" ON "learner_invites"("expiresAt");
CREATE UNIQUE INDEX "learner_invites_tokenHash_key" ON "learner_invites"("tokenHash");
CREATE INDEX "learner_sign_in_tokens_accountId_idx" ON "learner_sign_in_tokens"("accountId");
CREATE INDEX "learner_sign_in_tokens_expiresAt_idx" ON "learner_sign_in_tokens"("expiresAt");
CREATE UNIQUE INDEX "learner_sign_in_tokens_tokenHash_key" ON "learner_sign_in_tokens"("tokenHash");
CREATE INDEX "learner_password_reset_tokens_accountId_idx" ON "learner_password_reset_tokens"("accountId");
CREATE INDEX "learner_password_reset_tokens_expiresAt_idx" ON "learner_password_reset_tokens"("expiresAt");
CREATE UNIQUE INDEX "learner_password_reset_tokens_tokenHash_key" ON "learner_password_reset_tokens"("tokenHash");

ALTER TABLE "learner_account_students" ADD CONSTRAINT "learner_account_students_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "learner_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_account_students" ADD CONSTRAINT "learner_account_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_account_households" ADD CONSTRAINT "learner_account_households_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "learner_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_account_households" ADD CONSTRAINT "learner_account_households_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_sso_identities" ADD CONSTRAINT "learner_sso_identities_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "learner_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_invites" ADD CONSTRAINT "learner_invites_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_invites" ADD CONSTRAINT "learner_invites_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_invites" ADD CONSTRAINT "learner_invites_acceptedAccountId_fkey" FOREIGN KEY ("acceptedAccountId") REFERENCES "learner_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learner_invites" ADD CONSTRAINT "learner_invites_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learner_sign_in_tokens" ADD CONSTRAINT "learner_sign_in_tokens_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "learner_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learner_password_reset_tokens" ADD CONSTRAINT "learner_password_reset_tokens_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "learner_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
