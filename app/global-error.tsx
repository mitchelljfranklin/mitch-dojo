"use client";

import { useEffect, useSyncExternalStore } from "react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { defaultLocale, localeDirection, type Locale } from "@/lib/i18n/config";
import {
  GLOBAL_ERROR_MESSAGES,
  resolveGlobalErrorLocale,
} from "@/lib/i18n/global-error-messages";

function readLocaleFromCookie(): Locale {
  return resolveGlobalErrorLocale(
    typeof document === "undefined" ? undefined : document.cookie,
  );
}

function subscribeToLocale() {
  return () => {};
}

function GlobalErrorContent({ error }: { error: Error & { digest?: string } }) {
  const translate = useTranslations("Errors");
  useEffect(() => {
    console.error(
      "Global error boundary caught:",
      error.message,
      error.digest ? `(digest: ${error.digest})` : "",
    );
  }, [error]);

  return (
    <main
      id="main-content"
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <h1 className="text-2xl font-semibold tracking-tight">
        {translate("title")}
      </h1>
      <p className="text-muted-foreground max-w-md text-sm">
        {translate("description")}
      </p>
      {error.digest ? (
        <p className="text-muted-foreground font-mono text-xs select-all">
          {translate("reference", { digest: error.digest })}
        </p>
      ) : null}
      <Button onClick={() => window.location.reload()}>
        <RotateCcw className="size-4" aria-hidden="true" />
        {translate("tryAgain")}
      </Button>
    </main>
  );
}

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const locale = useSyncExternalStore(
    subscribeToLocale,
    readLocaleFromCookie,
    () => defaultLocale,
  );
  const messages = { Errors: GLOBAL_ERROR_MESSAGES[locale] };

  return (
    <html lang={locale} dir={localeDirection(locale)} suppressHydrationWarning>
      <body className="bg-background text-foreground min-h-svh antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <GlobalErrorContent error={error} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
