import { getCurrentUser } from "@/lib/auth";
import { hasAnyPermission, type Permission } from "@/lib/permissions";

// Route handlers must answer with HTTP auth errors, not HTML redirects.
export async function requireAnyApiPermission(
  permissions: readonly Permission[],
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasAnyPermission(user.permissions, permissions)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  return user;
}

export async function requireApiPermission(permission: Permission) {
  return requireAnyApiPermission([permission]);
}
