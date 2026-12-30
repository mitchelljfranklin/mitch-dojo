import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getTrainerVerificationView } from "@/lib/db/verifications";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ trainerId: string }> },
) {
  const auth = await requireApiPermission(PERMISSIONS.CLASSES_VIEW);

  if (auth instanceof Response) return auth;
  const { trainerId } = await params;
  const view = await getTrainerVerificationView(trainerId);
  return Response.json({
    rows: view.rows.map((row) => ({
      ...row,
      issuedAt: row.issuedAt ? row.issuedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    })),
    summary: view.summary,
  });
}
