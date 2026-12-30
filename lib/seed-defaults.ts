import type { PrismaClient } from "../prisma/generated/prisma/client";

export const SEED_MARKER_CATEGORY = "seed";
export const DEFAULT_LOCATION_SEED_MARKER = "seed.defaultLocationInitialized";
export const AGREEMENT_TEMPLATES_SEED_MARKER =
  "seed.agreementTemplatesInitialized";
export const SEED_BOOTSTRAP_STARTED_MARKER = "seed.bootstrapStarted";
export const SEED_BOOTSTRAP_COMPLETED_MARKER = "seed.bootstrapCompleted";
export const DEFAULT_LOCATION_NAME = "Main Dojo";

export const SEEDED_AGREEMENT_TEMPLATES = [
  {
    title: "Privacy information notice",
    sortOrder: 1,
    body:
      "# Privacy information notice\n\n" +
      "Replace this text with your school's privacy notice: what personal " +
      "and health information you collect, why you collect it, who you share " +
      "it with, and how members can access or correct their data.\n\n" +
      "By signing, the member confirms they have read and understood this notice.",
  },
  {
    sortOrder: 2,
    title: "Informed consent — contact sport",
    body:
      "# Informed consent\n\n" +
      "Replace this text with your informed-consent statement: the risks of " +
      "participating in martial arts as a contact activity, the member's " +
      "responsibility to declare medical conditions, and your conditions of " +
      "participation.\n\n" +
      "By signing, the member confirms they have read and understood this consent.",
  },
  {
    sortOrder: 3,
    title: "Safety, respect & discipline expectations",
    body:
      "# Safety and expectations\n\n" +
      "Replace this text with your safety rules and expectations: what may " +
      "and may not be worn, jewellery and grooming, respect and discipline " +
      "on the mats, and the consequences of breaches.\n\n" +
      "By signing, the member confirms they have read and understood these expectations.",
  },
] as const;

async function writeMarker(prisma: PrismaClient, key: string): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key },
    update: {},
    create: {
      category: SEED_MARKER_CATEGORY,
      key,
      value: { initialized: true },
      isSecret: false,
    },
  });
}

// Distinguishes a fresh/partially completed first bootstrap (safe to create
// missing defaults) from a legacy database that was already customised before
// seed markers existed (never recreate defaults the school renamed/deleted).
export async function beginSeedBootstrap(
  prisma: PrismaClient,
): Promise<boolean> {
  const [started, completed] = await Promise.all([
    prisma.appSetting.findUnique({
      where: { key: SEED_BOOTSTRAP_STARTED_MARKER },
      select: { key: true },
    }),
    prisma.appSetting.findUnique({
      where: { key: SEED_BOOTSTRAP_COMPLETED_MARKER },
      select: { key: true },
    }),
  ]);
  if (completed) return false;
  if (started) return true;

  const domainCounts = await Promise.all([
    prisma.location.count(),
    prisma.agreementDocument.count(),
    prisma.user.count(),
    prisma.student.count(),
  ]);
  if (domainCounts.reduce((total, count) => total + count, 0) === 0) {
    await writeMarker(prisma, SEED_BOOTSTRAP_STARTED_MARKER);
    return true;
  }
  // Existing pre-marker deployment: never recreate its defaults, and mark
  // bootstrap complete straight away so a crash during this run cannot later
  // resurrect deleted content.
  await writeMarker(prisma, SEED_BOOTSTRAP_COMPLETED_MARKER);
  return false;
}

export async function completeSeedBootstrap(
  prisma: PrismaClient,
): Promise<void> {
  await writeMarker(prisma, SEED_BOOTSTRAP_COMPLETED_MARKER);
}

export async function seedDefaultLocation(
  prisma: PrismaClient,
  options: { allowCreateDefaults: boolean },
): Promise<void> {
  const marker = await prisma.appSetting.findUnique({
    where: { key: DEFAULT_LOCATION_SEED_MARKER },
    select: { key: true },
  });
  if (marker) return;

  const existingByName = await prisma.location.findUnique({
    where: { name: DEFAULT_LOCATION_NAME },
    select: { id: true },
  });
  const anyExisting = existingByName
    ? existingByName
    : await prisma.location.findFirst({ select: { id: true } });
  if (anyExisting || !options.allowCreateDefaults) {
    await writeMarker(prisma, DEFAULT_LOCATION_SEED_MARKER);
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.location.create({
      data: { name: DEFAULT_LOCATION_NAME, isActive: true, sortOrder: 0 },
    });
    await tx.appSetting.upsert({
      where: { key: DEFAULT_LOCATION_SEED_MARKER },
      update: {},
      create: {
        category: SEED_MARKER_CATEGORY,
        key: DEFAULT_LOCATION_SEED_MARKER,
        value: { initialized: true },
        isSecret: false,
      },
    });
  });
}

export async function seedAgreementTemplates(
  prisma: PrismaClient,
  options: { allowCreateDefaults: boolean },
): Promise<void> {
  const marker = await prisma.appSetting.findUnique({
    where: { key: AGREEMENT_TEMPLATES_SEED_MARKER },
    select: { key: true },
  });
  if (marker) return;

  const existingDocs = await prisma.agreementDocument.count();
  if (existingDocs > 0 || !options.allowCreateDefaults) {
    await writeMarker(prisma, AGREEMENT_TEMPLATES_SEED_MARKER);
    return;
  }

  await prisma.$transaction(async (tx) => {
    for (const template of SEEDED_AGREEMENT_TEMPLATES) {
      await tx.agreementDocument.create({
        data: {
          title: template.title,
          bodyMarkdown: template.body,
          version: 0,
          sortOrder: template.sortOrder,
          versions: {
            create: {
              version: 0,
              title: template.title,
              bodyMarkdown: template.body,
            },
          },
        },
      });
    }
    await tx.appSetting.upsert({
      where: { key: AGREEMENT_TEMPLATES_SEED_MARKER },
      update: {},
      create: {
        category: SEED_MARKER_CATEGORY,
        key: AGREEMENT_TEMPLATES_SEED_MARKER,
        value: { initialized: true },
        isSecret: false,
      },
    });
  });
}
