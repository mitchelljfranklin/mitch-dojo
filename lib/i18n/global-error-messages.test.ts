import { describe, expect, it } from "vitest";

import ar from "../../messages/ar.json";
import de from "../../messages/de.json";
import en from "../../messages/en.json";
import es from "../../messages/es.json";
import fr from "../../messages/fr.json";
import hi from "../../messages/hi.json";
import itMessages from "../../messages/it.json";
import ja from "../../messages/ja.json";
import ko from "../../messages/ko.json";
import pt from "../../messages/pt.json";
import ru from "../../messages/ru.json";
import zh from "../../messages/zh.json";
import {
  GLOBAL_ERROR_MESSAGES,
  resolveGlobalErrorLocale,
} from "./global-error-messages";
import { LOCALES } from "./config";

const CATALOGS = {
  en,
  es,
  pt,
  fr,
  de,
  it: itMessages,
  ja,
  ko,
  zh,
  ar,
  hi,
  ru,
};

describe("GLOBAL_ERROR_MESSAGES", () => {
  it("matches the Errors catalog for every locale", () => {
    for (const locale of LOCALES) {
      const errors = CATALOGS[locale].Errors;
      expect(GLOBAL_ERROR_MESSAGES[locale]).toEqual({
        title: errors.title,
        description: errors.description,
        tryAgain: errors.tryAgain,
        reference: errors.reference,
      });
    }
  });

  it("has non-empty copy including an interpolation-friendly reference", () => {
    for (const locale of LOCALES) {
      const copy = GLOBAL_ERROR_MESSAGES[locale];
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.description.length).toBeGreaterThan(0);
      expect(copy.tryAgain.length).toBeGreaterThan(0);
      expect(copy.reference).toContain("{digest}");
    }
  });
});

describe("resolveGlobalErrorLocale", () => {
  it("reads a supported locale from the cookie header", () => {
    expect(resolveGlobalErrorLocale(undefined)).toBe("en");
    expect(resolveGlobalErrorLocale("theme=dark; NEXT_LOCALE=es")).toBe("es");
    expect(resolveGlobalErrorLocale("NEXT_LOCALE=ar; theme=light")).toBe("ar");
    expect(resolveGlobalErrorLocale("NEXT_LOCALE=fr")).toBe("fr");
  });

  it("falls back safely for malformed or unsupported values", () => {
    expect(resolveGlobalErrorLocale("NEXT_LOCALE=xx")).toBe("en");
    expect(resolveGlobalErrorLocale("NEXT_LOCALE=%E0%A4%A")).toBe("en");
    expect(resolveGlobalErrorLocale("OTHER=es")).toBe("en");
  });
});
