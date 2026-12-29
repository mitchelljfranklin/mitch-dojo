import { getCurrentUser } from "@/lib/auth";
import { getLearnerSession } from "@/lib/learner-auth";
import { listAccessibleStudents } from "@/lib/db/learners";
import { getStorage } from "@/lib/storage";
import { prisma } from "@/lib/prisma";
import { hasPermission, PERMISSIONS } from "@/lib/permissions";
import { getLearningPageAccess } from "@/lib/db/learning";
import { isLearningEnabled } from "@/lib/settings";

export const runtime = "nodejs";

// Authenticated asset delivery. Staff with learning:view may preview any
// asset; a learner may fetch an asset when at least one linked student can
// view its page. Locked pages never release their body images.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ assetId: string }> },
) {
  if (!(await isLearningEnabled())) {
    return new Response("Not found", { status: 404 });
  }
  const { assetId } = await params;
  const asset = await prisma.learningAsset.findUnique({
    where: { id: assetId },
    select: {
      storageKey: true,
      mimeType: true,
      fileName: true,
      pageId: true,
      page: { select: { status: true } },
    },
  });
  if (!asset) {
    return new Response("Not found", { status: 404 });
  }

  let allowed = false;

  const staff = await getCurrentUser();
  if (staff && hasPermission(staff.permissions, PERMISSIONS.LEARNING_VIEW)) {
    allowed = true;
  }

  if (!allowed) {
    const session = await getLearnerSession();
    if (session && asset.page.status === "PUBLISHED") {
      const students = await listAccessibleStudents(session.accountId);
      for (const student of students) {
        const access = await getLearningPageAccess(student.id, asset.pageId);
        if (access.state === "VISIBLE") {
          allowed = true;
          break;
        }
      }
    }
  }

  if (!allowed) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const storage = await getStorage();
    const buffer = await storage.read(asset.storageKey);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Disposition": `inline; filename="${asset.fileName.replace(/[^a-zA-Z0-9._-]+/g, "-")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
