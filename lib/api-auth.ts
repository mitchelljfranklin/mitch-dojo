import { getCurrentUser } from "@/lib/auth";
import {
  hasPermission as permissionInList,
  type Permission,
} from "@/lib/permissions";

// Route handlers must answer with HTTP auth errors, not HTML redirects.
export async function requireApiPermission(permission: Permission) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!permissionInList(user.permissions, permission)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  return user;
}
