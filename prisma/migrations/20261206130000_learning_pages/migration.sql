-- Learning content: the page tree is the menu; GROUP entries are headings,
-- CONTENT entries are pages. Rules are any-of discipline/rank pairs.
CREATE TYPE "LearningPageKind" AS ENUM ('CONTENT', 'GROUP', 'SCHEDULE');
CREATE TYPE "LearningPageStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "learning_pages" (
    "id" TEXT NOT NULL,
    "kind" "LearningPageKind" NOT NULL DEFAULT 'CONTENT',
    "title" TEXT NOT NULL,
    "menuLabel" TEXT,
    "slug" TEXT,
    "summary" TEXT,
    "bodyMarkdown" TEXT NOT NULL DEFAULT '',
    "parentId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "showInMenu" BOOLEAN NOT NULL DEFAULT true,
    "status" "LearningPageStatus" NOT NULL DEFAULT 'DRAFT',
    "isHome" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_pages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_page_rules" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "disciplineId" TEXT NOT NULL,
    "minimumBeltId" TEXT,

    CONSTRAINT "learning_page_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_assets" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_assets_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_pages_slug_key" ON "learning_pages"("slug");
CREATE INDEX "learning_pages_parentId_sortOrder_idx" ON "learning_pages"("parentId", "sortOrder");
CREATE INDEX "learning_pages_status_idx" ON "learning_pages"("status");
CREATE UNIQUE INDEX "learning_page_rules_pageId_disciplineId_minimumBeltId_key" ON "learning_page_rules"("pageId", "disciplineId", "minimumBeltId");
CREATE INDEX "learning_page_rules_disciplineId_idx" ON "learning_page_rules"("disciplineId");
CREATE INDEX "learning_page_rules_minimumBeltId_idx" ON "learning_page_rules"("minimumBeltId");
CREATE INDEX "learning_assets_pageId_idx" ON "learning_assets"("pageId");
CREATE UNIQUE INDEX "learning_assets_storageKey_key" ON "learning_assets"("storageKey");

ALTER TABLE "learning_pages" ADD CONSTRAINT "learning_pages_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "learning_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_pages" ADD CONSTRAINT "learning_pages_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learning_pages" ADD CONSTRAINT "learning_pages_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learning_page_rules" ADD CONSTRAINT "learning_page_rules_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "learning_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_page_rules" ADD CONSTRAINT "learning_page_rules_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_page_rules" ADD CONSTRAINT "learning_page_rules_minimumBeltId_fkey" FOREIGN KEY ("minimumBeltId") REFERENCES "belt_range_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "learning_assets" ADD CONSTRAINT "learning_assets_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "learning_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "learning_assets" ADD CONSTRAINT "learning_assets_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
