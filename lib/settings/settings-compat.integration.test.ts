import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import {
  getAppearanceSettings,
  getCommunicationsSettings,
  getEmailSettings,
  getEmailTemplateSettings,
  getMembershipsSettings,
  getOrganizationSettings,
  getSsoSettings,
  getStorageSettings,
  getStorageSettingsView,
  updateEmailSettings,
  updateMembershipsSettings,
  updateSsoSettings,
  updateStorageSettings,
} from "@/lib/settings";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const CATEGORIES = [
  "organization",
  "email",
  "email.template",
  "appearance",
  "storage",
  "memberships",
  "communications",
  "sso",
] as const;

let backup: {
  key: string;
  category: string;
  value: unknown;
  isSecret: boolean;
}[] = [];

async function upsertSetting(category: string, field: string, value: unknown) {
  const key = `${category}.${field}`;
  await prisma.appSetting.upsert({
    where: { key },
    update: { value: value as never, category },
    create: { key, category, value: value as never },
  });
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  backup = await prisma.appSetting.findMany({
    where: { category: { in: [...CATEGORIES] } },
    select: { key: true, category: true, value: true, isSecret: true },
  });
  await prisma.appSetting.deleteMany({
    where: { category: { in: [...CATEGORIES] } },
  });
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  await prisma.appSetting.deleteMany({
    where: { category: { in: [...CATEGORIES] } },
  });
  for (const row of backup) {
    await prisma.appSetting.create({
      data: {
        key: row.key,
        category: row.category,
        value: row.value as never,
        isSecret: row.isSecret,
      },
    });
  }
});

describe.skipIf(!hasTestDatabase)("legacy settings read compatibility", () => {
  it("clamps legacy over-cap rows instead of throwing on every read", async () => {
    await upsertSetting("organization", "name", "n".repeat(150));
    await upsertSetting("email", "fromName", "f".repeat(150));
    await upsertSetting(
      "email.template",
      "classReminderSubject",
      "s".repeat(250),
    );
    await upsertSetting(
      "email.template",
      "classReminderBody",
      "b".repeat(20_100),
    );
    await upsertSetting("appearance", "logoKey", "l".repeat(600));
    await upsertSetting("communications", "bookingStaffAlertRecipients", [
      "ok@example.test",
      "x".repeat(255) + "@example.test",
    ]);
    await upsertSetting("sso", "oidcName", "o".repeat(150));
    await upsertSetting("sso", "allowedDomain", "d".repeat(300));

    const organization = await getOrganizationSettings();
    expect(organization.name).toHaveLength(120);

    const email = await getEmailSettings();
    expect(email.fromName).toHaveLength(120);

    const template = await getEmailTemplateSettings();
    expect(template.classReminderSubject).toHaveLength(200);
    expect(template.classReminderBody).toHaveLength(20_000);

    const appearance = await getAppearanceSettings();
    expect(appearance.logoKey).toHaveLength(512);

    const communications = await getCommunicationsSettings();
    expect(communications.bookingStaffAlertRecipients).toEqual([
      "ok@example.test",
    ]);

    const sso = await getSsoSettings();
    expect(sso.oidcName).toHaveLength(120);
    expect(sso.allowedDomain).toBe("");
  });

  it("falls back malformed legacy membership currency and repairs it on save", async () => {
    await upsertSetting("memberships", "currency", "123");

    expect((await getMembershipsSettings()).currency).toBe("USD");

    await updateMembershipsSettings({ currency: "EUR" });
    expect((await getMembershipsSettings()).currency).toBe("EUR");
  });

  it("allows repairing legacy email and SSO rows through partial updates", async () => {
    await upsertSetting("email", "fromName", "f".repeat(150));
    await updateEmailSettings({ smtpHost: "smtp.example.test" });
    expect((await getEmailSettings()).smtpHost).toBe("smtp.example.test");

    await upsertSetting("sso", "oidcIssuer", "i".repeat(600));
    await updateSsoSettings({ oidcIssuer: "https://issuer.example.test" });
    expect((await getSsoSettings()).oidcIssuer).toBe(
      "https://issuer.example.test",
    );
  });

  it("decrypts stored storage secrets without applying plaintext caps to ciphertext", async () => {
    const s3Secret = "s".repeat(1000);
    const azureConnectionString = "c".repeat(3500);
    await updateStorageSettings({
      provider: "local",
      s3Bucket: "bucket",
      s3Region: "us-east-1",
      s3AccessKeyId: "access-key",
      s3SecretAccessKey: s3Secret,
      azureConnectionString,
      azureContainerName: "container",
    });

    const storedSecret = await prisma.appSetting.findUnique({
      where: { key: "storage.s3SecretAccessKey" },
    });
    expect(String(storedSecret?.value).length).toBeGreaterThan(1024);

    const settings = await getStorageSettings();
    expect(settings.s3SecretAccessKey).toBe(s3Secret);
    expect(settings.azureConnectionString).toBe(azureConnectionString);
    const view = await getStorageSettingsView();
    expect(view.s3SecretConfigured).toBe(true);
    expect(view.azureConnectionStringConfigured).toBe(true);

    await expect(
      updateStorageSettings({
        provider: "local",
        s3Bucket: "bucket",
        s3Region: "us-east-1",
        s3AccessKeyId: "access-key",
        s3SecretAccessKey: "x".repeat(1025),
        azureConnectionString: "",
        azureContainerName: "container",
      }),
    ).rejects.toThrow();
  });

  it("rejects over-cap SSO writes and over-long client secrets", async () => {
    await expect(
      updateSsoSettings({ oidcIssuer: "x".repeat(501) }),
    ).rejects.toThrow();
    await expect(
      updateSsoSettings({ entraIdClientSecret: "x".repeat(2049) }),
    ).rejects.toThrow("SSO client secret is too long.");
  });
});
