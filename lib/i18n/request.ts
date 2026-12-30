import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { getOrganizationSettings } from "@/lib/settings";

import { isLocale, LOCALE_COOKIE, type Locale } from "./config";
import { resolveLocale } from "./locale";

const MESSAGE_LOADERS: Record<
  Locale,
  () => Promise<{ default: Record<string, unknown> }>
> = {
  en: () => import("../../messages/en.json"),
  es: () => import("../../messages/es.json"),
  pt: () => import("../../messages/pt.json"),
  fr: () => import("../../messages/fr.json"),
  de: () => import("../../messages/de.json"),
  it: () => import("../../messages/it.json"),
  ja: () => import("../../messages/ja.json"),
  ko: () => import("../../messages/ko.json"),
  zh: () => import("../../messages/zh.json"),
  ar: () => import("../../messages/ar.json"),
  hi: () => import("../../messages/hi.json"),
  ru: () => import("../../messages/ru.json"),
};

export default getRequestConfig(async ({ locale: localeOverride }) => {
  // An explicit locale passed to getTranslations({locale}) / getFormatter etc.
  // must win over the cookie, school default and Accept-Language header.
  if (isLocale(localeOverride)) {
    return {
      locale: localeOverride,
      messages: (await MESSAGE_LOADERS[localeOverride]()).default,
    };
  }

  // `cookies()`/`headers()` throw outside a request scope (the scheduler,
  // cron email, report jobs, scripts calling getTranslations()/getFormatter()
  // without an explicit locale). A missing request must fall back to the
  // school default instead of failing the job with
  // "'cookies' was called outside a request scope".
  let cookieLocale: string | undefined;
  let acceptLanguage: string | null = null;
  try {
    cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  } catch {
    // No request scope: resolve from the school default below.
  }
  try {
    acceptLanguage = (await headers()).get("accept-language");
  } catch {
    // No request scope: no browser preference to read.
  }

  // The school's default language lives in Settings; a database that is not
  // ready yet (first boot, setup screen) must not break locale resolution.
  let organizationDefault: string | null = null;
  try {
    organizationDefault = (await getOrganizationSettings()).defaultLocale;
  } catch (error) {
    console.error(
      "[i18n] failed to read the default language setting; using the browser fallback.",
      error instanceof Error ? error.message : String(error),
    );
  }

  const locale = resolveLocale({
    cookieLocale,
    organizationDefault,
    acceptLanguage,
  });

  return {
    locale,
    messages: (await MESSAGE_LOADERS[locale]()).default,
  };
});
