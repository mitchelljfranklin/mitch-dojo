import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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
      <Card>
        <CardHeader>
          <CardTitle>{translate("title")}</CardTitle>
          <CardDescription>{translate("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ResetPasswordForm token={token} />
          <Link
            href="/learn/login"
            className="text-muted-foreground text-xs underline"
          >
            {translate("back")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
