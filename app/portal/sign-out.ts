"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { signOut } from "@/lib/learner-auth";
import { LEARNING_LAST_PAGE_COOKIE } from "@/lib/learning/resume";
import { PORTAL_TOKEN_COOKIE } from "@/lib/portal-cookie";

// Plain form action: clears both learner auth paths (account session and the
// legacy magic-link cookie), then lands on the portal's signed-out state.
export async function portalSignOutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PORTAL_TOKEN_COOKIE);
  cookieStore.set(LEARNING_LAST_PAGE_COOKIE, "", {
    path: "/learn",
    maxAge: 0,
  });
  await signOut({ redirect: false }).catch(() => undefined);
  redirect("/portal");
}
