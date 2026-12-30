-- AlterTable
ALTER TABLE "users" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "learner_accounts" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
