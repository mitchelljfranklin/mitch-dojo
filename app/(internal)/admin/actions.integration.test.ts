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
  updateAppearanceSettings,
} from "@/lib/settings";
import {
  appearanceSettingsSchema,
  type AppearanceSettings,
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

const { saveAppearanceSettings } = await import("./actions");

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let originalAppearance: AppearanceSettings;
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

beforeAll(async () => {
  if (!hasTestDatabase) return;
  originalAppearance = await getAppearanceSettings();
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
  deleteSpy.mockClear();
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  vi.restoreAllMocks();
  await updateAppearanceSettings(originalAppearance);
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
