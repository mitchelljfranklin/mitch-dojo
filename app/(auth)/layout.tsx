import { getTranslations } from "next-intl/server";

import { LocaleSwitcher } from "@/components/locale-switcher";
import { getAppearanceSettings, getOrganizationSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [appearance, organization, translate] = await Promise.all([
    getAppearanceSettings(),
    getOrganizationSettings(),
    getTranslations("Auth"),
  ]);

  return (
    <div className="relative grid min-h-svh place-items-center p-4">
      <div className="absolute end-4 top-4 z-10">
        <LocaleSwitcher />
      </div>
      <div className="absolute inset-0 overflow-hidden">
        <div className="from-primary/5 via-background to-primary/10 absolute inset-0 bg-gradient-to-br" />
        <div className="bg-primary/5 absolute -end-32 -top-32 size-96 rounded-full blur-3xl" />
        <div className="bg-primary/5 absolute -start-32 -bottom-32 size-64 rounded-full blur-3xl" />
      </div>
      <div className="relative w-full max-w-md" id="main-content">
        {appearance.logoKey ? (
          <div className="mb-6 flex flex-col items-center gap-3">
            {/* Both variants rendered; CSS swaps per theme. Bare on both —
                each variant is made for its background. */}
            <img
              src={`/api/brand/logo?v=${appearance.logoKey}`}
              alt={organization.name}
              width={96}
              height={56}
              className={`h-14 w-auto object-contain ${
                appearance.logoDarkKey ? "dark:hidden" : ""
              }`}
            />
            {appearance.logoDarkKey ? (
              <img
                src={`/api/brand/logo?variant=dark&v=${appearance.logoDarkKey}`}
                alt={organization.name}
                width={96}
                height={56}
                className="hidden h-14 w-auto object-contain dark:block"
              />
            ) : null}
            <h1 className="text-muted-foreground text-sm font-medium">
              {organization.name}
            </h1>
          </div>
        ) : (
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">
              {organization.name}
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              {translate("tagline")}
            </p>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
