import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { learnerMagicSignInAction } from "@/lib/actions/learner-auth";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Learner.magic");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

type MagicPageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export default async function LearnerMagicLinkPage({
  searchParams,
}: MagicPageProps) {
  const query = await searchParams;
  const translate = await getTranslations("Learner.magic");
  const token = query.token ?? "";

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <CardHeader>
          <CardTitle>{translate("title")}</CardTitle>
          <CardDescription>{translate("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          {!token ? (
            <div className="flex flex-col gap-3">
              <p className="text-muted-foreground text-sm">
                {translate("invalid")}
              </p>
              <Button asChild size="sm" variant="outline">
                <Link href="/learn/login">{translate("back")}</Link>
              </Button>
            </div>
          ) : (
            <form
              action={learnerMagicSignInAction}
              className="flex flex-col gap-3"
            >
              <input type="hidden" name="token" value={token} />
              <input
                type="hidden"
                name="next"
                value={query.next ?? "/portal"}
              />
              <p className="text-muted-foreground text-sm">
                {translate("hint")}
              </p>
              <Button type="submit">{translate("continue")}</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
