import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Link } from "@/components/ui/link";

import { LearnAuthCard } from "../../learn-auth-card";
import { ForgotPasswordForm } from "./forgot-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.forgot");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

export default async function LearnerForgotPasswordPage() {
  const translate = await getTranslations("Learner.forgot");
  return (
    <LearnAuthCard
      title={translate("title")}
      description={translate("subtitle")}
    >
      <div className="flex flex-col gap-4">
        <ForgotPasswordForm />
        <Link href="/learn/login" variant="muted" className="text-xs">
          {translate("back")}
        </Link>
      </div>
    </LearnAuthCard>
  );
}
