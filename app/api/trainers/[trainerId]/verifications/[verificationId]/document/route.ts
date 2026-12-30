import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getTrainerVerificationDocument } from "@/lib/db/verifications";
import { getStorage } from "@/lib/storage";

export async function GET(
  _request: Request,
  {
    params,
  }: { params: Promise<{ trainerId: string; verificationId: string }> },
) {
  const auth = await requireApiPermission(PERMISSIONS.CLASSES_VIEW);

  if (auth instanceof Response) return auth;
  const { trainerId, verificationId } = await params;
  const document = await getTrainerVerificationDocument(
    trainerId,
    verificationId,
  );
  if (!document) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const storage = await getStorage();
    const buffer = await storage.read(document.storageKey);
    const extension =
      document.storageKey.split(".").pop()?.toLowerCase() ?? "bin";
    const baseName = document.typeName
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .slice(0, 60);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${baseName || "verification"}.${extension}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
