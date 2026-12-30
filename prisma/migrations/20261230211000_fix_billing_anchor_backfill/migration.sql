UPDATE "enrollments" e
SET "billingAnchorDay" = CASE
  WHEN p."planType" <> 'RECURRING'
    OR p."billingPeriod" IS NULL
    OR p."billingPeriod" = 'WEEKLY'
    OR e."nextInvoiceDate" IS NULL
  THEN NULL
  ELSE CAST(EXTRACT(DAY FROM e."nextInvoiceDate") AS INTEGER)
END
FROM "membership_plans" p
WHERE e."planId" = p."id";
