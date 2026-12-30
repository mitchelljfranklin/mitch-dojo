-- Reconcile any duplicate ACTIVE enrollments created before the partial unique
-- index existed: keep the earliest ACTIVE row per student and plan and end the
-- later duplicates (history and invoices are preserved).
WITH ranked AS (
  SELECT "id",
         row_number() OVER (
           PARTITION BY "studentId", "planId"
           ORDER BY "createdAt" ASC, "id" ASC
         ) AS rn
  FROM "enrollments"
  WHERE "status" = 'ACTIVE'
)
UPDATE "enrollments" AS e
SET "status" = 'ENDED',
    "endDate" = COALESCE(e."endDate", CURRENT_DATE),
    "nextInvoiceDate" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
FROM ranked AS r
WHERE e."id" = r."id" AND r.rn > 1;

DROP INDEX IF EXISTS "enrollments_studentId_planId_active_key";

-- Enforce at most one ACTIVE enrollment per student and plan. Paused/ended
-- history rows remain unrestricted so re-enrollment after a hold/end works.
CREATE UNIQUE INDEX "enrollments_studentId_planId_active_key"
  ON "enrollments" ("studentId", "planId")
  WHERE "status" = 'ACTIVE';
