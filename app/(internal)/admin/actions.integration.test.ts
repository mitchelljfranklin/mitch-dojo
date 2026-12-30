import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/permissions";
import {
  getAppearanceSettings,
  getOrganizationSettings,
  updateAppearanceSettings,
  updateOrganizationSettings,
} from "@/lib/settings";
import {
  appearanceSettingsSchema,
  type AppearanceSettings,
  type OrganizationSettings,
} from "@/lib/settings/schema";
import { storage } from "@/lib/storage";

const mocks = vi.hoisted(() => ({
  userId: "",
  permissions: [] as string[],
}));

vi.mock("@/lib/auth", () => ({
  requirePermission: async () => ({
    id: mocks.userId,
    permissions: mocks.permissions,
  }),
  getCurrentUser: async () => ({ id: mocks.userId }),
}));

const {
  saveAgreementDocumentAction,
  saveAppearanceSettings,
  saveEmailTemplatesAction,
  saveOrganizationSettings,
  saveSsoSettings,
} = await import("./actions");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let originalAppearance: AppearanceSettings;
let originalOrganization: OrganizationSettings;
let deleteSpy: ReturnType<typeof vi.spyOn>;

async function readStoredAppearance(): Promise<AppearanceSettings> {
  const rows = await prisma.appSetting.findMany({
    where: { category: "appearance" },
  });
  const record: Record<string, unknown> = {};
  for (const row of rows) {
    record[row.key.replace(/^appearance\./, "")] = row.value;
  }
  return appearanceSettingsSchema.parse(record);
}

function resetForm(): FormData {
  const form = new FormData();
  form.append("resetToDefaults", "true");
  return form;
}

function appearanceForm(overrides: Record<string, string> = {}): FormData {
  const values: Record<string, string> = {
    primaryHex: "#123456",
    secondaryHex: "#654321",
    borderRadius: "6",
    pageWidth: "wide",
    emailLogoVariant: "primary",
    bookingHeadline: "Join us on the mats",
    bookingDescription: "Free trial classes all week.",
    ...overrides,
  };
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    form.append(key, value);
  }
  return form;
}

beforeAll(async () => {
  if (!hasTestDatabase) return;
  originalAppearance = await getAppearanceSettings();
  originalOrganization = await getOrganizationSettings();
  const role = await prisma.role.create({
    data: {
      name: `Appearance Test ${suffix}`,
      permissions: [PERMISSIONS.SETTINGS_MANAGE],
      isSystem: false,
    },
  });
  const user = await prisma.user.create({
    data: {
      email: `appearance-${suffix}@example.test`,
      name: "Appearance Test",
      passwordHash: "not-used",
      roleId: role.id,
    },
  });
  mocks.userId = user.id;
  mocks.permissions = [PERMISSIONS.SETTINGS_MANAGE];
  deleteSpy = vi.spyOn(storage, "delete").mockResolvedValue(undefined);
});

afterEach(async () => {
  if (!hasTestDatabase) return;
  await updateAppearanceSettings(originalAppearance);
  await updateOrganizationSettings(originalOrganization);
  deleteSpy.mockClear();
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  vi.restoreAllMocks();
  await updateAppearanceSettings(originalAppearance);
  await updateOrganizationSettings(originalOrganization);
  await prisma.auditLog.deleteMany({ where: { userId: mocks.userId } });
  await prisma.user
    .deleteMany({ where: { id: mocks.userId } })
    .catch(() => undefined);
  await prisma.role
    .deleteMany({ where: { name: `Appearance Test ${suffix}` } })
    .catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("saveAppearanceSettings reset", () => {
  it("restores defaults, removes uploaded logos and records an audit entry", async () => {
    await updateAppearanceSettings({
      primaryHex: "#123456",
      secondaryHex: "#654321",
      logoKey: `logo-light-${suffix}.png`,
      logoDarkKey: `logo-dark-${suffix}.png`,
      emailLogoVariant: "dark",
      borderRadius: 4,
      pageWidth: "wide",
      bookingHeadline: "Custom headline",
      bookingDescription: "Custom description",
    });

    const result = await saveAppearanceSettings(undefined, resetForm());

    expect(result).toMatchObject({ ok: true });
    expect(
      result && "resetToken" in result ? result.resetToken : "",
    ).toBeTruthy();
    const stored = await readStoredAppearance();
    expect(stored).toEqual(appearanceSettingsSchema.parse({}));
    expect(deleteSpy).toHaveBeenCalledWith(`logo-light-${suffix}.png`);
    expect(deleteSpy).toHaveBeenCalledWith(`logo-dark-${suffix}.png`);

    const audit = await prisma.auditLog.findFirst({
      where: {
        userId: mocks.userId,
        entityType: "Setting",
        entityId: "appearance",
      },
    });
    expect(audit).not.toBeNull();
  });

  it("still returns a fresh reset token when settings are already defaults", async () => {
    await updateAppearanceSettings(appearanceSettingsSchema.parse({}));

    const first = await saveAppearanceSettings(undefined, resetForm());
    const second = await saveAppearanceSettings(undefined, resetForm());

    const firstToken =
      first && "resetToken" in first ? (first.resetToken ?? "") : "";
    const secondToken =
      second && "resetToken" in second ? (second.resetToken ?? "") : "";
    expect(firstToken).toBeTruthy();
    expect(secondToken).toBeTruthy();
    expect(secondToken).not.toBe(firstToken);
    expect(await readStoredAppearance()).toEqual(
      appearanceSettingsSchema.parse({}),
    );
    expect(deleteSpy).not.toHaveBeenCalled();
  });
});

describe.skipIf(!hasTestDatabase)("saveAppearanceSettings colours", () => {
  it("round-trips custom primary and secondary colours without wiping them", async () => {
    const first = await saveAppearanceSettings(undefined, appearanceForm());
    expect(first).toMatchObject({ ok: true });
    const stored = await readStoredAppearance();
    expect(stored.primaryHex).toBe("#123456");
    expect(stored.secondaryHex).toBe("#654321");

    // A later save with the same colour inputs must keep them intact.
    const second = await saveAppearanceSettings(
      undefined,
      appearanceForm({ borderRadius: "8", primaryHex: "#22c55e" }),
    );
    expect(second).toMatchObject({ ok: true });
    const afterSecond = await readStoredAppearance();
    expect(afterSecond.primaryHex).toBe("#22c55e");
    expect(afterSecond.secondaryHex).toBe("#654321");
    expect(afterSecond.borderRadius).toBe(8);
  });

  it("stores empty colour inputs as the built-in theme default", async () => {
    await saveAppearanceSettings(
      undefined,
      appearanceForm({ primaryHex: "", secondaryHex: "" }),
    );
    const stored = await readStoredAppearance();
    expect(stored.primaryHex).toBe("");
    expect(stored.secondaryHex).toBe("");
  });
});

describe.skipIf(!hasTestDatabase)(
  "saveOrganizationSettings booking copy",
  () => {
    it("updates appearance booking copy while preserving branding and auditing it", async () => {
      await updateAppearanceSettings({
        ...originalAppearance,
        primaryHex: "#123456",
        logoKey: `org-logo-${suffix}.png`,
        bookingHeadline: "Old headline",
        bookingDescription: "Old description",
      });

      const form = new FormData();
      form.append("name", `School ${suffix}`);
      form.append("supportEmail", `hello-${suffix}@example.test`);
      form.append("defaultCountry", "AU");
      form.append("defaultLocale", "en");
      form.append("bookingHeadline", "New booking headline");
      form.append("bookingDescription", "New supporting copy");

      const result = await saveOrganizationSettings(undefined, form);
      expect(result).toMatchObject({ ok: true });

      const organization = await getOrganizationSettings();
      expect(organization.name).toBe(`School ${suffix}`);
      const appearance = await readStoredAppearance();
      expect(appearance.bookingHeadline).toBe("New booking headline");
      expect(appearance.bookingDescription).toBe("New supporting copy");
      expect(appearance.primaryHex).toBe("#123456");
      expect(appearance.logoKey).toBe(`org-logo-${suffix}.png`);
      expect(deleteSpy).not.toHaveBeenCalled();

      const appearanceAudit = await prisma.auditLog.findFirst({
        where: {
          userId: mocks.userId,
          entityType: "Setting",
          entityId: "appearance",
        },
        orderBy: { createdAt: "desc" },
      });
      expect(appearanceAudit).not.toBeNull();
    });

    it("toggles learning content with the marker field and audits the flag", async () => {
      const baseFields: Record<string, string> = {
        name: originalOrganization.name,
        supportEmail: originalOrganization.supportEmail,
        defaultCountry: originalOrganization.defaultCountry,
        defaultLocale: originalOrganization.defaultLocale,
        learningEnabledPresent: "1",
      };
      const buildForm = (learningEnabled: boolean): FormData => {
        const form = new FormData();
        for (const [key, value] of Object.entries(baseFields)) {
          form.append(key, value);
        }
        if (learningEnabled) form.append("learningEnabled", "on");
        return form;
      };

      try {
        await saveOrganizationSettings(undefined, buildForm(false));
        expect((await getOrganizationSettings()).learningEnabled).toBe(false);
        const disabledAudit = await prisma.auditLog.findFirst({
          where: {
            userId: mocks.userId,
            entityType: "Setting",
            entityId: "organization",
          },
          orderBy: { createdAt: "desc" },
        });
        expect(disabledAudit?.meta).toMatchObject({ learningEnabled: false });

        await saveOrganizationSettings(undefined, buildForm(true));
        expect((await getOrganizationSettings()).learningEnabled).toBe(true);

        // A caller without the marker preserves the stored value.
        await saveOrganizationSettings(undefined, buildForm(false));
        const noMarker = new FormData();
        for (const [key, value] of Object.entries(baseFields)) {
          if (key !== "learningEnabledPresent") noMarker.append(key, value);
        }
        await saveOrganizationSettings(undefined, noMarker);
        expect((await getOrganizationSettings()).learningEnabled).toBe(false);
      } finally {
        await updateOrganizationSettings(originalOrganization);
      }
    });
  },
);

describe.skipIf(!hasTestDatabase)("admin free-text validation", () => {
  it("rejects over-long agreement document titles and bodies", async () => {
    const longTitle = new FormData();
    longTitle.set("title", "x".repeat(201));
    longTitle.set("bodyMarkdown", "Body");
    expect(await saveAgreementDocumentAction(undefined, longTitle)).toEqual({
      ok: false,
      message: "Keep the document title to 200 characters or fewer.",
    });

    const longBody = new FormData();
    longBody.set("title", "Agreement");
    longBody.set("bodyMarkdown", "x".repeat(20_001));
    expect(await saveAgreementDocumentAction(undefined, longBody)).toEqual({
      ok: false,
      message: "Keep the document body to 20000 characters or fewer.",
    });
  });

  it("rejects over-long SSO fields and client secrets", async () => {
    const longIssuer = new FormData();
    longIssuer.set("oidcIssuer", "x".repeat(501));
    expect(await saveSsoSettings(undefined, longIssuer)).toEqual({
      ok: false,
      message: "Check the sign-in settings and try again.",
    });

    const longSecret = new FormData();
    longSecret.set("entraIdClientSecret", "x".repeat(2049));
    expect(await saveSsoSettings(undefined, longSecret)).toEqual({
      ok: false,
      message: "Check the sign-in settings and try again.",
    });
  });

  it("rejects over-long email template subjects and bodies", async () => {
    const form = new FormData();
    form.set("classReminderSubject", "x".repeat(201));
    form.set("classReminderBody", "Body");
    expect(await saveEmailTemplatesAction(undefined, form)).toEqual({
      ok: false,
      message:
        "Keep each subject to 200 characters and each message to 20000 characters or fewer.",
    });

    const longBody = new FormData();
    longBody.set("classReminderSubject", "Subject");
    longBody.set("classReminderBody", "x".repeat(20_001));
    expect(await saveEmailTemplatesAction(undefined, longBody)).toEqual({
      ok: false,
      message:
        "Keep each subject to 200 characters and each message to 20000 characters or fewer.",
    });
  });
});
