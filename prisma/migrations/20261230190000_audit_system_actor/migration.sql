ALTER TABLE "audit_logs" ADD COLUMN "systemActor" BOOLEAN NOT NULL DEFAULT false;

UPDATE "audit_logs"
SET "systemActor" = true
WHERE "userId" IS NULL
  AND (
    "action" IN (
      'WEBSITE_BOOKING',
      'ACCEPT_LEARNER_INVITE',
      'RESET_LEARNER_PASSWORD',
      'CHANGE_LEARNER_PASSWORD',
      'UPDATE_PORTAL_CONTACT',
      'UPDATE_EMAIL_PREFERENCE'
    )
    OR ("action" = 'CREATE_USER' AND "meta" ->> 'bootstrap' = 'true')
    OR ("action" = 'RECORD_AGREEMENT' AND "meta" ->> 'method' = 'PORTAL')
    OR ("action" = 'UPDATE_ATTENDANCE' AND "meta" ->> 'source' = 'CHECKIN')
  );
