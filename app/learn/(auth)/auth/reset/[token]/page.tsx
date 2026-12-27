import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { SectionCard } from "@/components/section-card";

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
    <div className="mx-auto max-w-md">
      <SectionCard
        title={translate("title")}
        description={translate("subtitle")}
      >
        <div className="flex flex-col gap-4">
          <ResetPasswordForm token={token} />
          <Link
            href="/learn/login"
            className="text-muted-foreground text-xs underline"
          >
            {translate("back")}
          </Link>
        </div>
      </SectionCard>
    </div>
  );
}
