import { redirect } from "next/navigation";

import { getLearnerSession } from "@/lib/learner-auth";

export const dynamic = "force-dynamic";

export default async function LearnHomePage() {
  const session = await getLearnerSession();
  redirect(session ? "/portal" : "/learn/login");
}
