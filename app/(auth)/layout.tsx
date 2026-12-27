import { getTranslations } from "next-intl/server";

import { BrandMark } from "@/components/brand-mark";
import { LocaleSwitcher } from "@/components/locale-switcher";

export const dynamic = "force-dynamic";

export default async function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const translate = await getTranslations("Auth");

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
      <main className="relative w-full max-w-md" id="main-content">
        <div className="mb-4 flex flex-col items-center text-center">
          <BrandMark />
          <p className="text-muted-foreground -mt-2 text-sm">
            {translate("tagline")}
          </p>
        </div>
        {children}
      </main>
    </div>
  );
}
