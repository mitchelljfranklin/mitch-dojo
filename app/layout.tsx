import type { Metadata } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { ThemeTokens } from "@/lib/theme-tokens";
import { localeDirection } from "@/lib/i18n/config";
import { getAppearanceSettings, getOrganizationSettings } from "@/lib/settings";

const poppins = Poppins({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistSubtext = Geist({
  variable: "--font-subtext",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const [org, appearance] = await Promise.all([
    getOrganizationSettings(),
    getAppearanceSettings(),
  ]).catch((err) => {
    console.error(
      "Failed to load settings for metadata:",
      err instanceof Error ? err.message : String(err),
    );
    return [{ name: "My Dojo" }, { logoKey: "" }] as const;
  });

  const orgName = org.name || "My Dojo";
  const locale = await getLocale();
  const translate = await getTranslations({ locale, namespace: "Metadata" });
  const icons = appearance.logoKey
    ? [{ url: `/api/brand/logo?v=${appearance.logoKey}` }]
    : [{ url: "/favicon.ico" }];

  return {
    title: { template: `%s — ${orgName}`, default: orgName },
    description: translate("description"),
    icons,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const locale = await getLocale();
  const messages = await getMessages();
  const translateCommon = await getTranslations({
    locale,
    namespace: "Common",
  });

  return (
    <html
      lang={locale}
      dir={localeDirection(locale)}
      suppressHydrationWarning
      className={`${poppins.variable} ${geistSubtext.variable} ${geistMono.variable}`}
    >
      <body className="min-h-svh antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <a
            href="#main-content"
            className="bg-primary text-primary-foreground sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-md focus:px-4 focus:py-2"
          >
            {translateCommon("skipToContent")}
          </a>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
            nonce={nonce}
          >
            <ThemeTokens />
            {children}
            <Toaster />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
