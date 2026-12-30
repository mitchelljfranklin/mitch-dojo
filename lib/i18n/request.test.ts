import { describe, expect, it, vi } from "vitest";

const { cookiesMock, headersMock, getOrganizationSettingsMock } = vi.hoisted(
  () => ({
    cookiesMock: vi.fn(),
    headersMock: vi.fn(),
    getOrganizationSettingsMock: vi.fn(),
  }),
);

vi.mock("next/headers", () => ({
  cookies: cookiesMock,
  headers: headersMock,
}));

vi.mock("@/lib/settings", () => ({
  getOrganizationSettings: getOrganizationSettingsMock,
}));

import requestConfig from "@/lib/i18n/request";

type RequestConfigParams = {
  locale?: string;
  requestLocale: Promise<string | undefined>;
};

const loadConfig = (
  params: { locale?: string } = {},
): Promise<{ locale: string; messages: Record<string, unknown> }> => {
  const loader = requestConfig as unknown as (
    context: RequestConfigParams,
  ) => Promise<{ locale: string; messages: Record<string, unknown> }>;
  return loader({
    locale: params.locale,
    requestLocale: Promise.resolve(params.locale),
  });
};

function cookieStore(value?: string) {
  return { get: () => (value === undefined ? undefined : { value }) };
}

function headerStore(value?: string) {
  return { get: () => value ?? null };
}

function noRequestScope() {
  throw new Error("'cookies' was called outside a request scope.");
}

describe("i18n request config", () => {
  it("honours an explicit locale override over request and school defaults", async () => {
    cookiesMock.mockResolvedValue(cookieStore("fr"));
    headersMock.mockResolvedValue(headerStore("de-DE,de;q=0.9"));
    getOrganizationSettingsMock.mockResolvedValue({ defaultLocale: "es" });

    const config = await loadConfig({ locale: "ja" });

    expect(config.locale).toBe("ja");
    expect(config.messages.Common).toMatchObject({
      cancel: "キャンセル",
      save: "保存",
    });
    expect(cookiesMock).not.toHaveBeenCalled();
    expect(headersMock).not.toHaveBeenCalled();
    expect(getOrganizationSettingsMock).not.toHaveBeenCalled();
  });

  it("ignores an unsupported explicit locale override", async () => {
    cookiesMock.mockResolvedValue(cookieStore("fr"));
    headersMock.mockResolvedValue(headerStore("de-DE,de;q=0.9"));
    getOrganizationSettingsMock.mockResolvedValue({ defaultLocale: "es" });

    expect((await loadConfig({ locale: "xx" })).locale).toBe("fr");
  });

  it("falls back to the school default without a request scope (cron)", async () => {
    cookiesMock.mockImplementation(noRequestScope);
    headersMock.mockImplementation(noRequestScope);
    getOrganizationSettingsMock.mockResolvedValue({ defaultLocale: "es" });

    const config = await loadConfig();

    expect(config.locale).toBe("es");
    expect(Object.keys(config.messages).length).toBeGreaterThan(0);
  });

  it("still loads messages when the settings lookup fails", async () => {
    cookiesMock.mockRejectedValue(new Error("no request"));
    headersMock.mockRejectedValue(new Error("no request"));
    getOrganizationSettingsMock.mockRejectedValue(new Error("db not ready"));

    const config = await loadConfig();

    expect(config.locale).toBe("en");
    expect(Object.keys(config.messages).length).toBeGreaterThan(0);
  });

  it("prefers the locale cookie inside a request", async () => {
    cookiesMock.mockResolvedValue(cookieStore("fr"));
    headersMock.mockResolvedValue(headerStore("de-DE,de;q=0.9"));
    getOrganizationSettingsMock.mockResolvedValue({ defaultLocale: "es" });

    expect((await loadConfig()).locale).toBe("fr");
  });

  it("uses Accept-Language when no cookie or school default is usable", async () => {
    cookiesMock.mockRejectedValue(new Error("no request"));
    headersMock.mockResolvedValue(headerStore("fr-CA,fr;q=0.9"));
    getOrganizationSettingsMock.mockResolvedValue({ defaultLocale: null });

    expect((await loadConfig()).locale).toBe("fr");
  });
});
