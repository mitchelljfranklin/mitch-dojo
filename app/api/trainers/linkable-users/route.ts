import { requireApiPermission } from "@/lib/api-auth";
import { PERMISSIONS } from "@/lib/permissions";
import { listLinkableUsers } from "@/lib/db/trainers";

export async function GET() {
  const auth = await requireApiPermission(PERMISSIONS.CLASSES_EDIT);

  if (auth instanceof Response) return auth;
  const users = await listLinkableUsers();
  return Response.json(users);
}
