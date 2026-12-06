-- CreateTable
CREATE TABLE "learning_page_students" (
    "pageId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_page_students_pkey" PRIMARY KEY ("pageId","studentId")
);

-- CreateIndex
CREATE INDEX "learning_page_students_studentId_idx" ON "learning_page_students"("studentId");

-- AddForeignKey
ALTER TABLE "learning_page_students" ADD CONSTRAINT "learning_page_students_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "learning_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_page_students" ADD CONSTRAINT "learning_page_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
