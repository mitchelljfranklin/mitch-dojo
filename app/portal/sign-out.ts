"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { signOut } from "@/lib/learner-auth";
import { LEARNING_LAST_PAGE_COOKIE } from "@/lib/learning/resume";

const PORTAL_COOKIE = "portal_token";

// Plain form action: clears both learner auth paths (account session and the
// legacy magic-link cookie), then lands on the portal's signed-out state.
export async function portalSignOutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PORTAL_COOKIE);
  cookieStore.set(LEARNING_LAST_PAGE_COOKIE, "", {
    path: "/learn",
    maxAge: 0,
  });
  await signOut({ redirect: false }).catch(() => undefined);
  redirect("/portal");
}
