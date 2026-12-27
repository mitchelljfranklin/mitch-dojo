import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SectionCard } from "@/components/section-card";
import { countUsers } from "@/lib/db/users";

import { SetupForm } from "./setup-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Auth");
  return { title: translate("setup.title") };
}

export default async function SetupPage() {
  if ((await countUsers()) > 0) {
    redirect("/login");
  }

  const translate = await getTranslations("Auth.setup");

  return (
    <SectionCard
      titleLevel={1}
      title={translate("title")}
      description={translate("description")}
    >
      <SetupForm />
    </SectionCard>
  );
}
