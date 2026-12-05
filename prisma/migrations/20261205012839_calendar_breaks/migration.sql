-- AlterTable
ALTER TABLE "class_sessions" ADD COLUMN     "cancelledByBreakId" TEXT;

-- CreateTable
CREATE TABLE "calendar_breaks" (
    "id" TEXT NOT NULL,
    "locationId" TEXT,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "calendar_breaks_startDate_endDate_idx" ON "calendar_breaks"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "calendar_breaks_locationId_idx" ON "calendar_breaks"("locationId");

-- CreateIndex
CREATE INDEX "class_sessions_cancelledByBreakId_idx" ON "class_sessions"("cancelledByBreakId");

-- AddForeignKey
ALTER TABLE "calendar_breaks" ADD CONSTRAINT "calendar_breaks_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_sessions" ADD CONSTRAINT "class_sessions_cancelledByBreakId_fkey" FOREIGN KEY ("cancelledByBreakId") REFERENCES "calendar_breaks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
