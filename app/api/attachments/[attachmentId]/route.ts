import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { storage } from "@/lib/storage";

const INLINE_SAFE_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

export async function GET(
  request: Request,
  { params }: { params: Promise<{ attachmentId: string }> },
) {
  const { attachmentId } = await params;

  const auth = await requireApiPermission(PERMISSIONS.STUDENTS_VIEW);

  if (auth instanceof Response) return auth;

  const studentId = new URL(request.url).searchParams.get("studentId")?.trim();
  if (!studentId) {
    return new Response("Attachment not found", { status: 404 });
  }
  const attachment = await prisma.attachment.findFirst({
    where: {
      id: attachmentId,
      entityType: "Student",
      entityId: studentId,
    },
  });
  if (!attachment) {
    return new Response("Attachment not found", { status: 404 });
  }

  try {
    const file = await storage.read(attachment.storageKey);

    const isInline = INLINE_SAFE_MIME_TYPES.includes(attachment.mimeType);

    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": isInline
          ? attachment.mimeType
          : "application/octet-stream",
        "Content-Disposition": isInline
          ? "inline"
          : `attachment; filename="${encodeURIComponent(attachment.fileName)}"`,
        "Content-Length": String(file.length),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      `Error reading attachment ${attachmentId}:`,
      error instanceof Error ? error.message : String(error),
    );
    return new Response("Error reading file", { status: 500 });
  }
}
