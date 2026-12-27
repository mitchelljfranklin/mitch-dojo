import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { SectionCard } from "@/components/section-card";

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
    <div className="mx-auto max-w-md">
      <SectionCard
        title={translate("title")}
        description={translate("subtitle")}
      >
        <div className="flex flex-col gap-4">
          <ForgotPasswordForm />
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
