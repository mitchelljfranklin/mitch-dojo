ALTER TABLE "enrollments" ADD COLUMN "billingAnchorDay" INTEGER;

UPDATE "enrollments"
SET "billingAnchorDay" = CAST(
  EXTRACT(DAY FROM ("nextInvoiceDate" AT TIME ZONE 'UTC')) AS INTEGER
)
WHERE "nextInvoiceDate" IS NOT NULL;
