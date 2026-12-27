import type { Metadata } from "next";
import NextLink from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PrintButton } from "@/components/print-button";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";
import { getLocation } from "@/lib/db/locations";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Admin.locations.print");
  return {
    title: translate("title"),
    robots: { index: false, follow: false },
  };
}

export default async function PrintCheckinQrPage({
  params,
}: {
  params: Promise<{ locationId: string }>;
}) {
  await requirePermission(PERMISSIONS.LOCATIONS_EDIT);
  const translate = await getTranslations("Admin.locations.print");
  const { locationId } = await params;
  const location = await getLocation(locationId);
  if (!location) {
    notFound();
  }

  const token = location.isActive ? location.checkinToken : null;
  const checkinUrl = token
    ? `${env.APP_URL.replace(/\/$/, "")}/checkin/${token}`
    : null;

  return (
    <main className="bg-white p-8 text-neutral-900 print:p-0">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Button asChild variant="outline" size="sm">
            <NextLink href="/admin/locations">
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              {translate("back")}
            </NextLink>
          </Button>
          {checkinUrl ? <PrintButton /> : null}
        </div>

        {checkinUrl ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <p
              className="text-sm font-medium tracking-wide text-neutral-500 uppercase"
              dir="auto"
            >
              {location.name}
            </p>
            <h1 className="text-2xl font-semibold" dir="auto">
              {translate("heading")}
            </h1>
            <img
              src={`/api/locations/${location.id}/checkin-qr?v=${token}`}
              alt={translate("heading")}
              width={288}
              height={288}
              className="size-72 border border-neutral-300 p-2"
            />
            <p className="text-lg font-medium">{translate("scanHint")}</p>
            <p className="text-xs text-neutral-500">{translate("urlLabel")}</p>
            <p className="font-mono text-xs break-all" dir="ltr">
              {checkinUrl}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-6 text-center">
            <TriangleAlert
              aria-hidden="true"
              className="size-6 text-amber-700"
            />
            <h1 className="text-lg font-semibold text-amber-950">
              {translate(location.isActive ? "noTokenTitle" : "inactiveTitle")}
            </h1>
            <p className="text-sm text-amber-900">
              {translate(
                location.isActive
                  ? "noTokenDescription"
                  : "inactiveDescription",
              )}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
