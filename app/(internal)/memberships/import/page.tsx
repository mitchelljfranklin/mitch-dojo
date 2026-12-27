import Link from "next/link";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { InfoCallout } from "@/components/info-callout";
import { PageHeader } from "@/components/page-header";
import { SectionCard } from "@/components/section-card";
import { requirePermission } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/permissions";

import { EnrollmentImportForm } from "./enrollment-import-form";
import { otherImportLinks } from "@/lib/imports/links";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("Memberships.import");
  return { title: translate("metaTitle") };
}

export default async function ImportEnrollmentsPage() {
  const user = await requirePermission(PERMISSIONS.MEMBERSHIPS_EDIT);
  const otherImports = otherImportLinks("memberships", user.permissions);
  const translate = await getTranslations("Memberships.import");
  const translateMemberships = await getTranslations("Memberships");

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        segments={[
          {
            label: translateMemberships("title"),
            href: "/memberships",
          },
          { label: translate("title") },
        ]}
      />
      <PageHeader
        icon={Wallet}
        title={translate("title")}
        description={translate("subtitle")}
        actions={
          <Button asChild variant="outline">
            <Link href="/memberships">
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              {translate("back")}
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <SectionCard title={translate("uploadTitle")}>
            <EnrollmentImportForm otherImports={otherImports} />
          </SectionCard>
        </div>
        <aside className="flex min-w-0 flex-col gap-4">
          <SectionCard
            title={translate("formatTitle")}
            description={translate("formatDescription")}
          >
            <div className="flex flex-col gap-3 text-sm">
              <div className="bg-muted/30 overflow-x-auto rounded-lg border p-3 font-mono text-xs">
                Email,FirstName,LastName,Plan,StartDate
                <br />
                jane@example.com,Jane,Doe,Adult monthly,2026-09-01
                <br />
                ,Sam,Smith,Kids monthly,
              </div>
              <ul className="text-muted-foreground list-disc ps-5 text-xs">
                <li>
                  {translate.rich("studentLine", {
                    strong: (chunks) => <strong>{chunks}</strong>,
                  })}
                </li>
                <li>
                  {translate.rich("planLine", {
                    strong: (chunks) => <strong>{chunks}</strong>,
                  })}
                </li>
                <li>
                  {translate.rich("dateLine", {
                    strong: (chunks) => <strong>{chunks}</strong>,
                  })}
                </li>
              </ul>
              <InfoCallout tone="neutral">{translate("skipLine")}</InfoCallout>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
