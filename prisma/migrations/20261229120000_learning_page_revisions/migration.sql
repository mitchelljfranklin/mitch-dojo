-- CreateTable
CREATE TABLE "learning_page_revisions" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_page_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "learning_page_revisions_pageId_revision_key" ON "learning_page_revisions"("pageId", "revision");

-- CreateIndex
CREATE INDEX "learning_page_revisions_pageId_createdAt_idx" ON "learning_page_revisions"("pageId", "createdAt");

-- AddForeignKey
ALTER TABLE "learning_page_revisions" ADD CONSTRAINT "learning_page_revisions_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "learning_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_page_revisions" ADD CONSTRAINT "learning_page_revisions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reserve the new /learn/search route: rename any legacy content page that
-- previously used the "search" slug so the system route cannot shadow it.
UPDATE "learning_pages"
SET "slug" = 'search-' || lower("id")
WHERE "slug" = 'search';
