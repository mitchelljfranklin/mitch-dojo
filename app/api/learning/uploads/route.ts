import { randomUUID } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { getStorage } from "@/lib/storage";
import { prisma } from "@/lib/prisma";
import {
  hasAnyPermission,
  hasPermission,
  PERMISSIONS,
} from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { isLearningEnabled } from "@/lib/settings";
import { validateMagicBytes } from "@/lib/upload-validation";
import { FILE_NAME_MAX_LENGTH, ID_MAX_LENGTH } from "@/lib/schemas/limits";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

// Staff image upload for the learning editor. Assets are page-scoped and
// served through an authenticated route; no public storage URL is exposed.
export async function POST(request: Request) {
  if (!(await isLearningEnabled())) {
    return new Response("Learning content is disabled", { status: 404 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (
    !hasAnyPermission(user.permissions, [
      PERMISSIONS.LEARNING_AUTHOR,
      PERMISSIONS.LEARNING_MANAGE,
    ])
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!rateLimit("learning-upload", user.id, 30)) {
    return new Response("Too many uploads", { status: 429 });
  }

  // Reject an oversized request before buffering the whole multipart body.
  // The field-level size check below stays as the authoritative limit.
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BYTES + 512 * 1024) {
    return new Response("Image is too large", { status: 413 });
  }

  const formData = await request.formData();
  const pageId = String(formData.get("pageId") ?? "");
  const file = formData.get("file");

  if (!pageId || !(file instanceof File)) {
    return new Response("Missing file or page", { status: 400 });
  }
  if (pageId.length > ID_MAX_LENGTH) {
    return new Response("Invalid page", { status: 400 });
  }
  const fileName = file.name || `image.${EXTENSIONS[file.type] ?? "png"}`;
  if (fileName.length > FILE_NAME_MAX_LENGTH) {
    return new Response("File name is too long", { status: 400 });
  }
  const extension = EXTENSIONS[file.type];
  if (!extension) {
    return new Response("Unsupported image type", { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return new Response("Image is too large", { status: 413 });
  }

  const page = await prisma.learningPage.findUnique({
    where: { id: pageId },
    select: { id: true, status: true },
  });
  if (!page) {
    return new Response("Page not found", { status: 404 });
  }
  const canManage = hasPermission(
    user.permissions,
    PERMISSIONS.LEARNING_MANAGE,
  );
  if (!canManage && page.status !== "DRAFT") {
    return new Response("Forbidden", { status: 403 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!validateMagicBytes(extension, buffer)) {
    return new Response("Unsupported image type", { status: 415 });
  }

  const key = `learning/${pageId}/${randomUUID()}.${extension}`;
  const storage = await getStorage();
  await storage.save(key, buffer);

  const asset = await prisma.learningAsset.create({
    data: {
      pageId,
      storageKey: key,
      fileName,
      mimeType: file.type,
      sizeBytes: file.size,
      createdById: user.id,
    },
    select: { id: true },
  });

  return Response.json({ url: `/api/learning/assets/${asset.id}` });
}
