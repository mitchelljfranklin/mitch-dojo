import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { InfoCallout } from "@/components/info-callout";
import { SectionCard } from "@/components/section-card";
import { Link } from "@/components/ui/link";
import { getCurrentUser } from "@/lib/auth";
import { countUsers } from "@/lib/db/users";
import { findValidResetToken } from "@/lib/db/users";

import { ResetPasswordForm } from "./reset-password-form";

import { normalizeSearchParams } from "@/lib/query-params";
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Auth");
  return { title: translate("reset.title") };
}

type ResetPageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function ResetPasswordPage({
  searchParams,
}: ResetPageProps) {
  if ((await countUsers()) === 0) {
    redirect("/setup");
  }
  if (await getCurrentUser()) {
    redirect("/dashboard");
  }

  const { token } = normalizeSearchParams(await searchParams);
  const translate = await getTranslations("Auth.reset");

  if (!token) {
    return (
      <SectionCard
        titleLevel={1}
        title={translate("title")}
        description={translate("description")}
      >
        <InfoCallout tone="neutral">
          {translate("missing")}{" "}
          <Link href="/forgot-password">{translate("forgotLink")}</Link>.
        </InfoCallout>
      </SectionCard>
    );
  }

  const user = await findValidResetToken(token);

  if (!user) {
    return (
      <SectionCard
        titleLevel={1}
        title={translate("title")}
        description={translate("description")}
      >
        <InfoCallout tone="warning">
          {translate("expired")}{" "}
          <Link href="/forgot-password">{translate("forgotLink")}</Link>.
        </InfoCallout>
      </SectionCard>
    );
  }

  return (
    <SectionCard
      titleLevel={1}
      title={translate("title")}
      description={translate("description")}
    >
      <p className="text-muted-foreground mb-4 text-sm" dir="auto">
        {translate("forUser", { email: user.email })}
      </p>
      <ResetPasswordForm token={token} />
    </SectionCard>
  );
}
