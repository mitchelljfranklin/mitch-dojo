"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { signOut } from "@/lib/learner-auth";

const PORTAL_COOKIE = "portal_token";

// Plain form action: clears both learner auth paths (account session and the
// legacy magic-link cookie), then lands on the portal's signed-out state.
export async function portalSignOutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PORTAL_COOKIE);
  await signOut({ redirect: false }).catch(() => undefined);
  redirect("/portal");
}
