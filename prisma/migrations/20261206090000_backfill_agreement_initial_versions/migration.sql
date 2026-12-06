-- Seed-created documents predate version history: `prisma/seed.ts` wrote them
-- without a v0 snapshot row. Backfill it for documents still on their initial
-- version so a signature on v0 always has the body it covered.
--
-- Documents already edited past v0 cannot be reconstructed (the initial body
-- was overwritten). The PDF download resolves those legacy signatures as an
-- unsigned copy of the current document instead of attaching the signature to
-- text it did not cover.

INSERT INTO "agreement_document_versions" (
    "id",
    "documentId",
    "version",
    "title",
    "bodyMarkdown",
    "createdById",
    "createdAt"
)
SELECT
    gen_random_uuid()::text,
    document."id",
    0,
    document."title",
    document."bodyMarkdown",
    document."createdById",
    document."createdAt"
FROM "agreement_documents" AS document
WHERE document."version" = 0
  AND NOT EXISTS (
    SELECT 1
    FROM "agreement_document_versions" AS version
    WHERE version."documentId" = document."id"
      AND version."version" = 0
  );
