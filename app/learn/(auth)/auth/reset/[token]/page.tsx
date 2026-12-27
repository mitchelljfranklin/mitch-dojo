import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Link } from "@/components/ui/link";

import { LearnAuthCard } from "../../../learn-auth-card";
import { ResetPasswordForm } from "./reset-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.reset");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

type ResetPageProps = {
  params: Promise<{ token: string }>;
};

export default async function LearnerResetPasswordPage({
  params,
}: ResetPageProps) {
  const { token } = await params;
  const translate = await getTranslations("Learner.reset");

  return (
    <LearnAuthCard
      title={translate("title")}
      description={translate("subtitle")}
    >
      <div className="flex flex-col gap-4">
        <ResetPasswordForm token={token} />
        <Link href="/learn/login" variant="muted" className="text-xs">
          {translate("back")}
        </Link>
      </div>
    </LearnAuthCard>
  );
}
