import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LayoutDashboard } from "lucide-react";

import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const translate = await getTranslations("Errors");

  return (
    <main
      id="main-content"
      className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <h1 className="text-4xl font-semibold tracking-tight">404</h1>
      <p className="text-muted-foreground text-center text-sm">
        {translate("notFoundDescription")}
      </p>
      <Button asChild>
        <Link href="/dashboard">
          <LayoutDashboard className="size-4" aria-hidden="true" />
          {translate("backToDashboard")}
        </Link>
      </Button>
    </main>
  );
}
