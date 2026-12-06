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
      <Card>
        <CardHeader>
          <CardTitle>{translate("title")}</CardTitle>
          <CardDescription>{translate("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ForgotPasswordForm />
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
