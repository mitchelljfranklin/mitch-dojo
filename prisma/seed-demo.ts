import "dotenv/config";

import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import bcrypt from "bcryptjs";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaPGlite } from "pglite-prisma-adapter";

import { Prisma, PrismaClient } from "./generated/prisma/client";
import { DEFAULT_AUDIT_RETENTION_DAYS } from "../lib/audit-retention";
import {
  PERMISSIONS,
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_NAMES,
} from "../lib/permissions";
import { assertPgliteEngine } from "../lib/pglite-engine-guard";

// ---------------------------------------------------------------------------
// Demo seed for human review / manual QA.
//
// Usage (against a dedicated test database):
//   npm run db:seed:demo
//
// The target database is guarded: the Postgres database name in DATABASE_URL
// must contain "test" (a "test" elsewhere in the URL does not count). For a
// throwaway PGlite data directory set ALLOW_DEMO_SEED_ON_THIS_DB=1 and make
// sure no dev server is running on :3000.
//
// Demo data is idempotent and refreshes @sakura-demo.test accounts, demo
// courses/learning pages, deterministic demo invoices (id prefix
// "demo-invoice-"), incidents titled "[Demo]", and audit/email rows tagged
// with demo markers. It also configures the shared school settings, seeded
// locations/disciplines/agreement templates and learning pages for the demo,
// so run it only on a dedicated test database (see docs/advanced/demo-seed.md).
//
// Demo login accounts (all share the same password):
//   admin@demo.mitch-dojo.test      Admin
//   coach@demo.mitch-dojo.test      Trainer
//   frontdesk@demo.mitch-dojo.test  Front Desk (Demo) (custom role)
//   viewer@demo.mitch-dojo.test     Viewer
//   Password: DemoPassw0rd!2026
//
// Learner portal accounts (/learn/login):
//   maya.patel@sakura-demo.test     DemoPassw0rd!2026
//   sarah.bennett@sakura-demo.test  DemoPassw0rd!2026
//   liam.carter@sakura-demo.test    DemoPassw0rd!2026
// ---------------------------------------------------------------------------

const DEMO_PASSWORD = "DemoPassw0rd!2026";
const DEMO_DOMAIN = "sakura-demo.test";
const DEMO_INVOICE_MIN = 9000;

type DatabaseProvider = "postgres" | "pglite";

function resolveDatabaseProvider(
  rawProvider: string | undefined,
): DatabaseProvider {
  return rawProvider === "pglite" ? "pglite" : "postgres";
}

function resolveDataDir(): string {
  if (process.env.DATABASE_DIR) return process.env.DATABASE_DIR;
  if (process.env.DATABASE_URL?.startsWith("file:")) {
    return process.env.DATABASE_URL.slice("file:".length);
  }
  throw new Error("PGlite demo seed requires DATABASE_DIR to be set.");
}

function assertDemoTarget(provider: DatabaseProvider): void {
  if (provider === "postgres") {
    const rawUrl = process.env.DATABASE_URL ?? "";
    let databaseName = "";
    try {
      databaseName = decodeURIComponent(
        new URL(rawUrl).pathname.replace(/^\/+/, ""),
      );
    } catch {
      databaseName = "";
    }
    if (/test/i.test(databaseName)) return;
    throw new Error(
      'Refusing to seed demo data into a non-test Postgres database. The database name in DATABASE_URL must contain "test".',
    );
  }
  if (process.env.ALLOW_DEMO_SEED_ON_THIS_DB === "1") return;
  throw new Error(
    "Refusing to seed demo data into an unflagged PGlite data directory. Set ALLOW_DEMO_SEED_ON_THIS_DB=1 for a throwaway PGlite data dir.",
  );
}

let pgliteClient: PGlite | null = null;

async function createClient(provider: DatabaseProvider): Promise<PrismaClient> {
  if (provider === "pglite") {
    const { assertNoDevServer } = await import(
      new URL("../scripts/pglite-guard.mjs", import.meta.url).href
    );
    await assertNoDevServer();
    const dataDir = resolveDataDir();
    mkdirSync(dataDir, { recursive: true });
    assertPgliteEngine(dataDir);
    const client = new PGlite(dataDir);
    pgliteClient = client;
    return new PrismaClient({ adapter: new PrismaPGlite(client) });
  }
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL!,
  });
  return new PrismaClient({ adapter });
}

function utcDay(now: Date, offsetDays = 0): Date {
  const local = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + offsetDays,
  );
  return new Date(
    Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()),
  );
}

function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function monthDate(now: Date, monthsAgo: number, day: number, hour = 0): Date {
  return new Date(
    Date.UTC(now.getFullYear(), now.getMonth() - monthsAgo, day, hour, 0, 0),
  );
}

function currentMonthYearsAgo(now: Date, yearsAgo: number, day = 3): Date {
  return new Date(Date.UTC(now.getFullYear() - yearsAgo, now.getMonth(), day));
}

function isoDateUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

type DemoStatus = "TRIAL" | "ACTIVE" | "INACTIVE" | "ALUMNI";
type DemoTrialStage =
  "NEW" | "CONTACTED" | "FIRST_CLASS" | "CONVERTED" | "LOST";

type StudentDisciplineDefinition = {
  discipline: "Karate" | "Jujitsu";
  belt: string | null;
  credit?: number;
};

type StudentLocationDefinition = {
  location: "Main Dojo" | "Northside Dojo" | "Riverside Studio";
  primary?: boolean;
};

type StudentDefinition = {
  key: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  status: DemoStatus;
  trialStage?: DemoTrialStage;
  convertedDaysAgo?: number;
  joinedDaysAgo?: number;
  joinedAtOverride?: Date;
  locations: StudentLocationDefinition[];
  disciplines: StudentDisciplineDefinition[];
  household?: "Bennett Family" | "Foster Family";
  guardianName?: string;
  guardianEmail?: string;
  guardianPhone?: string;
  guardianRelationship?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  medicalMedications?: string;
  medicalConditions?: string;
  notes?: string;
  emailOptOut?: boolean;
  planKey?: "adult" | "junior" | "payg" | "adultEnded" | "juniorEnded";
  atRisk?: boolean;
};

const baseSettings: {
  category: string;
  key: string;
  value: Prisma.InputJsonValue;
}[] = [
  { category: "organization", key: "organization.name", value: "My Dojo" },
  {
    category: "organization",
    key: "organization.supportEmail",
    value: "",
  },
  {
    category: "organization",
    key: "organization.defaultLocale",
    value: "en",
  },
  {
    category: "organization",
    key: "organization.defaultCountry",
    value: "",
  },
  {
    category: "operations",
    key: "operations.loginRateLimitPerMin",
    value: 10,
  },
  {
    category: "operations",
    key: "operations.emailLogRetentionDays",
    value: 14,
  },
  {
    category: "operations",
    key: "operations.sessionTimeoutMinutes",
    value: 30,
  },
  {
    category: "operations",
    key: "operations.passwordResetPerMin",
    value: 1,
  },
  { category: "files", key: "files.maxUploadMb", value: 20 },
  {
    category: "files",
    key: "files.allowedExtensions",
    value: ["pdf", "png", "jpg", "jpeg", "docx", "xlsx"],
  },
  {
    category: "audit",
    key: "audit.retentionDays",
    value: DEFAULT_AUDIT_RETENTION_DAYS,
  },
  { category: "appearance", key: "appearance.primaryHex", value: "" },
  { category: "appearance", key: "appearance.secondaryHex", value: "" },
  { category: "appearance", key: "appearance.logoKey", value: "" },
  { category: "appearance", key: "appearance.borderRadius", value: 10 },
  { category: "appearance", key: "appearance.pageWidth", value: "constrained" },
  {
    category: "cron",
    key: "cron.internalSchedulerEnabled",
    value: true,
  },
];

const karateLadder = [
  { name: "White", colorHex: "#FFFFFF", order: 0, requiredTrainings: 0 },
  { name: "Yellow", colorHex: "#FFD700", order: 1, requiredTrainings: 25 },
  { name: "Orange", colorHex: "#FF8C00", order: 2, requiredTrainings: 50 },
  { name: "Green", colorHex: "#228B22", order: 3, requiredTrainings: 100 },
  { name: "Blue", colorHex: "#0057B8", order: 4, requiredTrainings: 150 },
  { name: "Purple", colorHex: "#7B2D8E", order: 5, requiredTrainings: 200 },
  { name: "Brown", colorHex: "#8B4513", order: 6, requiredTrainings: 250 },
  { name: "Red", colorHex: "#DC2626", order: 7, requiredTrainings: 280 },
  { name: "Black", colorHex: "#000000", order: 8, requiredTrainings: 300 },
];

const jujitsuLadder = [
  { name: "White", colorHex: "#FFFFFF", order: 0, requiredTrainings: 0 },
  { name: "Yellow", colorHex: "#FFD700", order: 1, requiredTrainings: 30 },
  { name: "Green", colorHex: "#228B22", order: 2, requiredTrainings: 70 },
  { name: "Blue", colorHex: "#0057B8", order: 3, requiredTrainings: 120 },
  { name: "Brown", colorHex: "#8B4513", order: 4, requiredTrainings: 180 },
  { name: "Black", colorHex: "#000000", order: 5, requiredTrainings: 260 },
];

async function run(): Promise<void> {
  const provider = resolveDatabaseProvider(process.env.DATABASE_PROVIDER);
  assertDemoTarget(provider);
  const prisma = await createClient(provider);
  const now = new Date();
  const today = utcDay(now);
  const demoPasswordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  try {
    console.log("Seeding demo prerequisites (roles, settings, locations)...");
    for (const definition of SYSTEM_ROLE_DEFINITIONS) {
      await prisma.role.upsert({
        where: { name: definition.name },
        update: {},
        create: {
          name: definition.name,
          description: definition.description,
          permissions: [...definition.permissions],
          isSystem: true,
        },
      });
    }
    const frontDeskRole = await prisma.role.upsert({
      where: { name: "Front Desk (Demo)" },
      update: {
        description:
          "Front-desk access: students, attendance, memberships and payments.",
        permissions: [
          PERMISSIONS.STUDENTS_VIEW,
          PERMISSIONS.STUDENTS_CREATE,
          PERMISSIONS.STUDENTS_EDIT,
          PERMISSIONS.INCIDENTS_VIEW,
          PERMISSIONS.INCIDENTS_MANAGE,
          PERMISSIONS.CLASSES_VIEW,
          PERMISSIONS.ATTENDANCE_VIEW,
          PERMISSIONS.ATTENDANCE_MARK,
          PERMISSIONS.MEMBERSHIPS_VIEW,
          PERMISSIONS.MEMBERSHIPS_EDIT,
          PERMISSIONS.ANALYTICS_VIEW,
          PERMISSIONS.LEARNING_VIEW,
          PERMISSIONS.PROFILE_VIEW,
        ],
        isSystem: false,
      },
      create: {
        name: "Front Desk (Demo)",
        description:
          "Front-desk access: students, attendance, memberships and payments.",
        permissions: [
          PERMISSIONS.STUDENTS_VIEW,
          PERMISSIONS.STUDENTS_CREATE,
          PERMISSIONS.STUDENTS_EDIT,
          PERMISSIONS.INCIDENTS_VIEW,
          PERMISSIONS.INCIDENTS_MANAGE,
          PERMISSIONS.CLASSES_VIEW,
          PERMISSIONS.ATTENDANCE_VIEW,
          PERMISSIONS.ATTENDANCE_MARK,
          PERMISSIONS.MEMBERSHIPS_VIEW,
          PERMISSIONS.MEMBERSHIPS_EDIT,
          PERMISSIONS.ANALYTICS_VIEW,
          PERMISSIONS.LEARNING_VIEW,
          PERMISSIONS.PROFILE_VIEW,
        ],
        isSystem: false,
      },
    });
    const adminRole = await prisma.role.findUniqueOrThrow({
      where: { name: SYSTEM_ROLE_NAMES.ADMIN },
    });
    const trainerRole = await prisma.role.findUniqueOrThrow({
      where: { name: SYSTEM_ROLE_NAMES.TRAINER },
    });
    const viewerRole = await prisma.role.findUniqueOrThrow({
      where: { name: SYSTEM_ROLE_NAMES.VIEWER },
    });

    for (const setting of baseSettings) {
      await prisma.appSetting.upsert({
        where: { key: setting.key },
        update: {},
        create: {
          category: setting.category,
          key: setting.key,
          value: setting.value,
        },
      });
    }
    const demoOverrides: { category: string; key: string; value: string }[] = [
      {
        category: "organization",
        key: "organization.name",
        value: "Sakura Martial Arts Academy",
      },
      {
        category: "organization",
        key: "organization.supportEmail",
        value: `office@${DEMO_DOMAIN}`,
      },
      {
        category: "organization",
        key: "organization.defaultCountry",
        value: "AU",
      },
      {
        category: "appearance",
        key: "appearance.bookingHeadline",
        value: "Book a free trial class at Sakura Martial Arts",
      },
      {
        category: "appearance",
        key: "appearance.bookingDescription",
        value:
          "Karate and Jujitsu for kids, teens and adults. Your first class is free - no experience needed.",
      },
      {
        category: "memberships",
        key: "memberships.currency",
        value: "USD",
      },
      {
        category: "memberships",
        key: "memberships.invoiceDueDays",
        value: "14",
      },
      {
        category: "memberships",
        key: "memberships.taxLabel",
        value: "Tax",
      },
    ];
    for (const setting of demoOverrides) {
      await prisma.appSetting.upsert({
        where: { key: setting.key },
        update: { category: setting.category, value: setting.value },
        create: {
          category: setting.category,
          key: setting.key,
          value: setting.value,
        },
      });
    }

    const mainDojo = await prisma.location.upsert({
      where: { name: "Main Dojo" },
      update: {
        address: "12 Sakura Lane, Springvale, VIC 3171",
        phone: "(03) 5550 1200",
        email: `main@${DEMO_DOMAIN}`,
        isActive: true,
        sortOrder: 0,
        checkinToken: "demo-checkin-main-dojo",
      },
      create: {
        name: "Main Dojo",
        address: "12 Sakura Lane, Springvale, VIC 3171",
        phone: "(03) 5550 1200",
        email: `main@${DEMO_DOMAIN}`,
        isActive: true,
        sortOrder: 0,
        checkinToken: "demo-checkin-main-dojo",
      },
    });
    const northside = await prisma.location.upsert({
      where: { name: "Northside Dojo" },
      update: {
        address: "88 Maple Road, Preston, VIC 3072",
        phone: "(03) 5550 1300",
        email: `northside@${DEMO_DOMAIN}`,
        isActive: true,
        sortOrder: 1,
        checkinToken: "demo-checkin-northside",
      },
      create: {
        name: "Northside Dojo",
        address: "88 Maple Road, Preston, VIC 3072",
        phone: "(03) 5550 1300",
        email: `northside@${DEMO_DOMAIN}`,
        isActive: true,
        sortOrder: 1,
        checkinToken: "demo-checkin-northside",
      },
    });
    const riverside = await prisma.location.upsert({
      where: { name: "Riverside Studio" },
      update: {
        address: "4 Riverwalk Avenue, Fairfield, VIC 3078",
        phone: "(03) 5550 1400",
        email: `riverside@${DEMO_DOMAIN}`,
        isActive: true,
        sortOrder: 2,
        checkinToken: "demo-checkin-riverside",
      },
      create: {
        name: "Riverside Studio",
        address: "4 Riverwalk Avenue, Fairfield, VIC 3078",
        phone: "(03) 5550 1400",
        email: `riverside@${DEMO_DOMAIN}`,
        isActive: true,
        sortOrder: 2,
        checkinToken: "demo-checkin-riverside",
      },
    });
    await prisma.location.upsert({
      where: { name: "Harbour Point Studio" },
      update: {
        address: "19 Bay Street, Williamstown, VIC 3016",
        isActive: false,
        sortOrder: 3,
      },
      create: {
        name: "Harbour Point Studio",
        address: "19 Bay Street, Williamstown, VIC 3016",
        isActive: false,
        sortOrder: 3,
      },
    });

    console.log("Seeding demo disciplines, ladders, staff and trainers...");
    const karate = await prisma.discipline.upsert({
      where: { name: "Karate" },
      update: { isActive: true },
      create: { name: "Karate" },
    });
    const jujitsu = await prisma.discipline.upsert({
      where: { name: "Jujitsu" },
      update: { isActive: true },
      create: { name: "Jujitsu" },
    });
    const beltLookup = new Map<
      string,
      {
        id: string;
        name: string;
        colorHex: string;
        order: number;
        requiredTrainings: number;
      }
    >();
    for (const [discipline, ladder] of [
      [karate, karateLadder],
      [jujitsu, jujitsuLadder],
    ] as const) {
      for (const entry of ladder) {
        const belt = await prisma.beltRangeEntry.upsert({
          where: {
            disciplineId_name: {
              disciplineId: discipline.id,
              name: entry.name,
            },
          },
          update: {},
          create: { ...entry, disciplineId: discipline.id },
        });
        beltLookup.set(`${discipline.name}:${entry.name}`, belt);
      }
    }

    const admin = await prisma.user.upsert({
      where: { email: `admin@demo.mitch-dojo.test` },
      update: {
        name: "Aiko Tanaka",
        roleId: adminRole.id,
        passwordHash: demoPasswordHash,
        disabled: false,
      },
      create: {
        email: `admin@demo.mitch-dojo.test`,
        name: "Aiko Tanaka",
        roleId: adminRole.id,
        passwordHash: demoPasswordHash,
      },
    });
    const coachUser = await prisma.user.upsert({
      where: { email: `coach@demo.mitch-dojo.test` },
      update: {
        name: "Marcus Silva",
        roleId: trainerRole.id,
        passwordHash: demoPasswordHash,
        disabled: false,
      },
      create: {
        email: `coach@demo.mitch-dojo.test`,
        name: "Marcus Silva",
        roleId: trainerRole.id,
        passwordHash: demoPasswordHash,
      },
    });
    const frontDeskUser = await prisma.user.upsert({
      where: { email: `frontdesk@demo.mitch-dojo.test` },
      update: {
        name: "Elena Rossi",
        roleId: frontDeskRole.id,
        passwordHash: demoPasswordHash,
        disabled: false,
      },
      create: {
        email: `frontdesk@demo.mitch-dojo.test`,
        name: "Elena Rossi",
        roleId: frontDeskRole.id,
        passwordHash: demoPasswordHash,
      },
    });
    await prisma.user.upsert({
      where: { email: `viewer@demo.mitch-dojo.test` },
      update: {
        name: "Sam Whitfield",
        roleId: viewerRole.id,
        passwordHash: demoPasswordHash,
        disabled: false,
      },
      create: {
        email: `viewer@demo.mitch-dojo.test`,
        name: "Sam Whitfield",
        roleId: viewerRole.id,
        passwordHash: demoPasswordHash,
      },
    });

    const marcus = await prisma.trainer.upsert({
      where: { email: `marcus.silva@${DEMO_DOMAIN}` },
      update: {
        name: "Marcus Silva",
        phone: "0412 555 201",
        bio: "Head instructor - Karate (4th dan) and Jujitsu (2nd dan). Coaching since 2009.",
        isActive: true,
        userId: coachUser.id,
      },
      create: {
        name: "Marcus Silva",
        email: `marcus.silva@${DEMO_DOMAIN}`,
        phone: "0412 555 201",
        bio: "Head instructor - Karate (4th dan) and Jujitsu (2nd dan). Coaching since 2009.",
        isActive: true,
        userId: coachUser.id,
      },
    });
    const hana = await prisma.trainer.upsert({
      where: { email: `hana.sato@${DEMO_DOMAIN}` },
      update: {
        name: "Hana Sato",
        phone: "0412 555 202",
        bio: "Jujitsu ground-game coach and junior Karate instructor. First-aid trained.",
        isActive: true,
      },
      create: {
        name: "Hana Sato",
        email: `hana.sato@${DEMO_DOMAIN}`,
        phone: "0412 555 202",
        bio: "Jujitsu ground-game coach and junior Karate instructor. First-aid trained.",
        isActive: true,
      },
    });
    await prisma.trainer.upsert({
      where: { email: `diego.alvarez@${DEMO_DOMAIN}` },
      update: {
        name: "Diego Alvarez",
        phone: "0412 555 203",
        bio: "Karate assistant coach (currently on leave).",
        isActive: false,
      },
      create: {
        name: "Diego Alvarez",
        email: `diego.alvarez@${DEMO_DOMAIN}`,
        phone: "0412 555 203",
        bio: "Karate assistant coach (currently on leave).",
        isActive: false,
      },
    });

    const verificationTypeDefinitions = [
      {
        name: "Working with children check",
        description: "Government clearance required before coaching juniors.",
        required: true,
        requiresExpiry: true,
        defaultValidityMonths: 60,
        sortOrder: 1,
      },
      {
        name: "First aid certificate",
        description: "Current workplace first-aid certificate.",
        required: true,
        requiresExpiry: true,
        defaultValidityMonths: 36,
        sortOrder: 2,
      },
      {
        name: "Coaching accreditation",
        description: "National coaching accreditation (recommended).",
        required: false,
        requiresExpiry: true,
        defaultValidityMonths: 24,
        sortOrder: 3,
      },
      {
        name: "Public liability insurance",
        description: "Professional indemnity / public liability cover.",
        required: false,
        requiresExpiry: true,
        defaultValidityMonths: 12,
        sortOrder: 4,
      },
    ];
    const verificationTypes = new Map<string, { id: string; name: string }>();
    for (const definition of verificationTypeDefinitions) {
      const record = await prisma.verificationType.upsert({
        where: { name: definition.name },
        update: { ...definition, isActive: true },
        create: { ...definition, isActive: true },
      });
      verificationTypes.set(definition.name, record);
    }
    const wwccType = verificationTypes.get("Working with children check")!;
    const firstAidType = verificationTypes.get("First aid certificate")!;
    const coachingType = verificationTypes.get("Coaching accreditation")!;
    const insuranceType = verificationTypes.get("Public liability insurance")!;
    const verificationRecords: {
      trainerId: string;
      typeId: string;
      referenceNumber: string;
      issuedAt: Date;
      expiresAt: Date;
      notes: string;
    }[] = [
      {
        trainerId: marcus.id,
        typeId: wwccType.id,
        referenceNumber: "WWC-884120",
        issuedAt: addUtcDays(today, -500),
        expiresAt: addUtcDays(today, 540),
        notes: "Verified by admin.",
      },
      {
        trainerId: marcus.id,
        typeId: firstAidType.id,
        referenceNumber: "FA-229104",
        issuedAt: addUtcDays(today, -1070),
        expiresAt: addUtcDays(today, 25),
        notes: "Renewal booked for next month.",
      },
      {
        trainerId: marcus.id,
        typeId: coachingType.id,
        referenceNumber: "CA-10022",
        issuedAt: addUtcDays(today, -400),
        expiresAt: addUtcDays(today, 320),
        notes: "",
      },
      {
        trainerId: hana.id,
        typeId: wwccType.id,
        referenceNumber: "WWC-771090",
        issuedAt: addUtcDays(today, -900),
        expiresAt: addUtcDays(today, -12),
        notes: "Expired - renewal form requested.",
      },
      {
        trainerId: hana.id,
        typeId: firstAidType.id,
        referenceNumber: "FA-310552",
        issuedAt: addUtcDays(today, -350),
        expiresAt: addUtcDays(today, 240),
        notes: "",
      },
      {
        trainerId: hana.id,
        typeId: insuranceType.id,
        referenceNumber: "PL-2026-4410",
        issuedAt: addUtcDays(today, -325),
        expiresAt: addUtcDays(today, 40),
        notes: "",
      },
    ];
    for (const record of verificationRecords) {
      const { trainerId, typeId, ...recordFields } = record;
      await prisma.trainerVerification.upsert({
        where: { trainerId_typeId: { trainerId, typeId } },
        update: recordFields,
        create: { ...record, recordedById: admin.id },
      });
    }

    console.log("Seeding demo agreement documents...");
    const agreementTemplates = [
      {
        title: "Privacy information notice",
        sortOrder: 1,
        body:
          "# Privacy information notice\n\n" +
          "Sakura Martial Arts Academy collects personal and health information so we can safely teach your family, manage memberships and meet our duty of care.\n\n" +
          "We never sell member data. You can request a copy or correction of your record through the member portal or the front desk.",
      },
      {
        title: "Informed consent — contact sport",
        sortOrder: 2,
        body:
          "# Informed consent\n\n" +
          "Martial arts is a contact activity. Students participate at their own pace and must tell an instructor about any injury, illness or medical condition before class.\n\n" +
          "I understand the risks of participation and consent to training under the academy's supervision.",
      },
      {
        title: "Safety, respect & discipline expectations",
        sortOrder: 3,
        body:
          "# Safety and expectations\n\n" +
          "Students bow when entering and leaving the mat, keep jewellery off, listen to the instructor and treat every training partner with respect.\n\n" +
          "Bullying, unsafe techniques or ignoring a stop signal are not tolerated.",
      },
    ];
    const agreementDocuments = new Map<
      string,
      { id: string; title: string; version: number }
    >();
    for (const template of agreementTemplates) {
      let document = await prisma.agreementDocument.findFirst({
        where: { title: template.title },
      });
      if (!document) {
        document = await prisma.agreementDocument.create({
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
                createdById: admin.id,
              },
            },
          },
        });
      }
      await prisma.agreementVersion.upsert({
        where: {
          documentId_version: { documentId: document.id, version: 0 },
        },
        update: {},
        create: {
          documentId: document.id,
          version: 0,
          title: template.title,
          bodyMarkdown: template.body,
          createdById: admin.id,
        },
      });
      agreementDocuments.set(template.title, {
        id: document.id,
        title: document.title,
        version: document.version,
      });
    }
    const safetyTitle = "Safety, respect & discipline expectations";
    const safetyDocument = agreementDocuments.get(safetyTitle)!;
    if (safetyDocument.version < 1) {
      const safetyVersionOneBody =
        "# Safety and expectations\n\n" +
        "Students bow when entering and leaving the mat, keep jewellery off, listen to the instructor and treat every training partner with respect.\n\n" +
        "Bring a water bottle and wear the approved uniform. If you feel unwell or injured, tell an instructor immediately.\n\n" +
        "Bullying, unsafe techniques or ignoring a stop signal are not tolerated.";
      await prisma.agreementVersion.upsert({
        where: {
          documentId_version: {
            documentId: safetyDocument.id,
            version: 1,
          },
        },
        update: {},
        create: {
          documentId: safetyDocument.id,
          version: 1,
          title: safetyTitle,
          bodyMarkdown: safetyVersionOneBody,
          createdById: admin.id,
        },
      });
      await prisma.agreementDocument.update({
        where: { id: safetyDocument.id },
        data: {
          title: safetyTitle,
          bodyMarkdown: safetyVersionOneBody,
          version: 1,
        },
      });
      safetyDocument.version = 1;
    }

    console.log("Seeding demo courses and sessions...");
    async function ensureCourse(input: {
      name: string;
      description: string;
      locationId: string;
      disciplineId: string;
      trainerId: string | null;
      isActive?: boolean;
    }) {
      const existing = await prisma.course.findFirst({
        where: { name: input.name, locationId: input.locationId },
      });
      if (existing) {
        return prisma.course.update({
          where: { id: existing.id },
          data: {
            description: input.description,
            disciplineId: input.disciplineId,
            trainerId: input.trainerId,
            isActive: input.isActive ?? true,
          },
        });
      }
      return prisma.course.create({
        data: {
          name: input.name,
          description: input.description,
          locationId: input.locationId,
          disciplineId: input.disciplineId,
          trainerId: input.trainerId,
          isActive: input.isActive ?? true,
        },
      });
    }

    const courses = {
      karateFundamentals: await ensureCourse({
        name: "Karate Fundamentals",
        description:
          "Kihon, basics and pad work. All Karate ranks welcome; beginners start here.",
        locationId: mainDojo.id,
        disciplineId: karate.id,
        trainerId: marcus.id,
      }),
      karateAdvanced: await ensureCourse({
        name: "Karate Advanced",
        description:
          "Advanced kata, bunkai and sparring drills for senior grades.",
        locationId: mainDojo.id,
        disciplineId: karate.id,
        trainerId: marcus.id,
      }),
      jujitsuGround: await ensureCourse({
        name: "Jujitsu Ground Game",
        description:
          "Breakfalls, guard work and submissions on the mats. Beginners welcome.",
        locationId: mainDojo.id,
        disciplineId: jujitsu.id,
        trainerId: hana.id,
      }),
      northsideJuniors: await ensureCourse({
        name: "Northside Karate Juniors",
        description:
          "Fun, structured Karate for children and teens (ages 6-16). Focus on coordination, respect and confidence.",
        locationId: northside.id,
        disciplineId: karate.id,
        trainerId: marcus.id,
      }),
      northsideAdults: await ensureCourse({
        name: "Northside Karate Adults",
        description:
          "Evening Karate for teens and adults, from white belt to black belt.",
        locationId: northside.id,
        disciplineId: karate.id,
        trainerId: hana.id,
      }),
      northsideJujitsu: await ensureCourse({
        name: "Northside Jujitsu",
        description:
          "Jujitsu fundamentals and mat work for Northside students.",
        locationId: northside.id,
        disciplineId: jujitsu.id,
        trainerId: hana.id,
      }),
      riversideJujitsu: await ensureCourse({
        name: "Riverside Jujitsu",
        description:
          "Jujitsu takedowns and mat work in a small-group studio setting.",
        locationId: riverside.id,
        disciplineId: jujitsu.id,
        trainerId: hana.id,
      }),
    };
    const demoCourseIds = Object.values(courses).map((course) => course.id);
    for (const courseId of demoCourseIds) {
      await prisma.trainingTime.deleteMany({ where: { courseId } });
    }
    const todayWeekday = today.getUTCDay();
    const trainingTimeDefinitions: {
      course: { id: string };
      weekday: number;
      startTime: string;
      endTime: string;
      trialBookable: boolean;
      capacity: number | null;
    }[] = [
      {
        course: courses.karateFundamentals,
        weekday: 1,
        startTime: "16:00",
        endTime: "17:00",
        trialBookable: true,
        capacity: 4,
      },
      {
        course: courses.karateFundamentals,
        weekday: 3,
        startTime: "16:00",
        endTime: "17:00",
        trialBookable: true,
        capacity: 4,
      },
      {
        course: courses.karateAdvanced,
        weekday: 1,
        startTime: "18:00",
        endTime: "19:30",
        trialBookable: false,
        capacity: null,
      },
      {
        course: courses.karateAdvanced,
        weekday: 3,
        startTime: "18:00",
        endTime: "19:30",
        trialBookable: false,
        capacity: null,
      },
      {
        course: courses.jujitsuGround,
        weekday: 2,
        startTime: "18:30",
        endTime: "20:00",
        trialBookable: true,
        capacity: 2,
      },
      {
        course: courses.jujitsuGround,
        weekday: 4,
        startTime: "18:30",
        endTime: "20:00",
        trialBookable: true,
        capacity: 2,
      },
      {
        course: courses.northsideJuniors,
        weekday: 2,
        startTime: "16:00",
        endTime: "17:00",
        trialBookable: true,
        capacity: 5,
      },
      {
        course: courses.northsideJuniors,
        weekday: 4,
        startTime: "16:00",
        endTime: "17:00",
        trialBookable: true,
        capacity: 5,
      },
      {
        course: courses.northsideAdults,
        weekday: 1,
        startTime: "19:00",
        endTime: "20:00",
        trialBookable: true,
        capacity: 4,
      },
      {
        course: courses.northsideAdults,
        weekday: 3,
        startTime: "19:00",
        endTime: "20:00",
        trialBookable: true,
        capacity: 4,
      },
      {
        course: courses.northsideJujitsu,
        weekday: 1,
        startTime: "18:00",
        endTime: "19:00",
        trialBookable: true,
        capacity: 4,
      },
      {
        course: courses.northsideJujitsu,
        weekday: 3,
        startTime: "18:00",
        endTime: "19:00",
        trialBookable: true,
        capacity: 4,
      },
      {
        course: courses.riversideJujitsu,
        weekday: 2,
        startTime: "16:30",
        endTime: "18:00",
        trialBookable: true,
        capacity: 3,
      },
      {
        course: courses.riversideJujitsu,
        weekday: 4,
        startTime: "16:30",
        endTime: "18:00",
        trialBookable: true,
        capacity: 3,
      },
    ];
    if (![1, 3].includes(todayWeekday)) {
      trainingTimeDefinitions.push({
        course: courses.karateFundamentals,
        weekday: todayWeekday,
        startTime: "17:30",
        endTime: "18:30",
        trialBookable: true,
        capacity: 2,
      });
    }
    if (![2, 4].includes(todayWeekday)) {
      trainingTimeDefinitions.push({
        course: courses.jujitsuGround,
        weekday: todayWeekday,
        startTime: "19:30",
        endTime: "21:00",
        trialBookable: true,
        capacity: 1,
      });
      trainingTimeDefinitions.push({
        course: courses.northsideJuniors,
        weekday: todayWeekday,
        startTime: "16:30",
        endTime: "17:30",
        trialBookable: true,
        capacity: 3,
      });
    }
    const trainingTimes = new Map<string, { id: string }>();
    for (const definition of trainingTimeDefinitions) {
      const record = await prisma.trainingTime.create({
        data: {
          courseId: definition.course.id,
          weekday: definition.weekday,
          startTime: definition.startTime,
          endTime: definition.endTime,
          trialBookable: definition.trialBookable,
          capacity: definition.capacity,
        },
      });
      trainingTimes.set(
        `${definition.course.id}:${definition.weekday}:${definition.startTime}`,
        record,
      );
    }

    const breakName = "Riverside floor refinishing";
    await prisma.calendarBreak.deleteMany({ where: { name: breakName } });
    const riversideBreak = await prisma.calendarBreak.create({
      data: {
        locationId: riverside.id,
        name: breakName,
        startDate: utcDay(now, 8),
        endDate: utcDay(now, 11),
        notes:
          "The Riverside Studio mat area is closed for sanding and re-oiling.",
      },
    });

    await prisma.classSession.deleteMany({
      where: { courseId: { in: demoCourseIds } },
    });

    const sessionRows: {
      courseId: string;
      locationId: string;
      date: Date;
      startTime: string;
      endTime: string;
      status: "SCHEDULED" | "CANCELLED";
      cancelledAt: Date | null;
      cancelledByBreakId: string | null;
    }[] = [];
    const courseById = new Map(
      Object.values(courses).map((course) => [course.id, course]),
    );
    for (let dayOffset = -84; dayOffset <= 15; dayOffset++) {
      const date = utcDay(now, dayOffset);
      const weekday = date.getUTCDay();
      for (const definition of trainingTimeDefinitions) {
        if (definition.weekday !== weekday) continue;
        const course = courseById.get(definition.course.id)!;
        const isClosed =
          course.locationId === riverside.id &&
          date.getTime() >= riversideBreak.startDate.getTime() &&
          date.getTime() <= riversideBreak.endDate.getTime();
        sessionRows.push({
          courseId: course.id,
          locationId: course.locationId,
          date,
          startTime: definition.startTime,
          endTime: definition.endTime,
          status: isClosed ? "CANCELLED" : "SCHEDULED",
          cancelledAt: isClosed ? now : null,
          cancelledByBreakId: isClosed ? riversideBreak.id : null,
        });
      }
    }
    await prisma.classSession.createMany({
      data: sessionRows,
      skipDuplicates: true,
    });
    const sessions = await prisma.classSession.findMany({
      where: { courseId: { in: demoCourseIds } },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    });

    console.log("Seeding demo households, students, belts and attendance...");
    async function ensureHousehold(input: {
      name: string;
      contactName: string;
      contactEmail: string;
      contactPhone: string;
      notes: string;
    }) {
      const existing = await prisma.household.findFirst({
        where: { name: input.name },
      });
      if (existing) {
        return prisma.household.update({
          where: { id: existing.id },
          data: input,
        });
      }
      return prisma.household.create({ data: input });
    }
    const bennettHousehold = await ensureHousehold({
      name: "Bennett Family",
      contactName: "Sarah Bennett",
      contactEmail: `sarah.bennett@${DEMO_DOMAIN}`,
      contactPhone: "0400 200 301",
      notes: "Two junior Karate students - siblings.",
    });
    const fosterHousehold = await ensureHousehold({
      name: "Foster Family",
      contactName: "David Foster",
      contactEmail: `david.foster@${DEMO_DOMAIN}`,
      contactPhone: "0400 200 302",
      notes: "",
    });

    const demoStudents: StudentDefinition[] = [
      {
        key: "liam",
        firstName: "Liam",
        lastName: "Carter",
        email: `liam.carter@${DEMO_DOMAIN}`,
        phone: "0400 100 101",
        dateOfBirth: "1994-03-18",
        status: "ACTIVE",
        joinedDaysAgo: 420,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "Green", credit: 110 }],
        emergencyContactName: "Emma Carter",
        emergencyContactPhone: "0400 100 111",
        addressLine: "31 Orchard Street",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        planKey: "adult",
        notes: "Prefers evening classes; training for his green belt grading.",
      },
      {
        key: "maya",
        firstName: "Maya",
        lastName: "Patel",
        email: `maya.patel@${DEMO_DOMAIN}`,
        phone: "0400 100 102",
        dateOfBirth: "1992-07-09",
        status: "ACTIVE",
        joinedDaysAgo: 540,
        locations: [
          { location: "Main Dojo", primary: true },
          { location: "Northside Dojo" },
        ],
        disciplines: [
          { discipline: "Karate", belt: "Blue", credit: 155 },
          { discipline: "Jujitsu", belt: "Green", credit: 75 },
        ],
        emergencyContactName: "Rohan Patel",
        emergencyContactPhone: "0400 100 112",
        addressLine: "7/14 Kingsway",
        city: "Glen Waverley",
        state: "VIC",
        postcode: "3150",
        country: "AU",
        medicalMedications: "Salbutamol reliever inhaler as needed.",
        medicalConditions:
          "Mild exercise-induced asthma. Keeps inhaler in kit bag.",
        planKey: "adult",
        notes: "Assistant at junior classes; cross-trains Karate and Jujitsu.",
      },
      {
        key: "noah",
        firstName: "Noah",
        lastName: "Nguyen",
        email: `noah.nguyen@${DEMO_DOMAIN}`,
        phone: "0400 100 103",
        dateOfBirth: "2010-11-02",
        status: "ACTIVE",
        joinedDaysAgo: 170,
        locations: [{ location: "Northside Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "Yellow", credit: 25 }],
        emergencyContactName: "Minh Nguyen",
        emergencyContactPhone: "0400 100 113",
        addressLine: "22 High Street",
        city: "Preston",
        state: "VIC",
        postcode: "3072",
        country: "AU",
        planKey: "adult",
        atRisk: true,
        notes: "Has not trained for three weeks - front desk follow-up due.",
      },
      {
        key: "sofia",
        firstName: "Sofia",
        lastName: "Rossi",
        email: `sofia.rossi@${DEMO_DOMAIN}`,
        phone: "0400 100 104",
        dateOfBirth: "1988-04-25",
        status: "ACTIVE",
        joinedDaysAgo: 330,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "Orange", credit: 50 }],
        emergencyContactName: "Marco Rossi",
        emergencyContactPhone: "0400 100 114",
        addressLine: "5/9 Station Street",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        planKey: "adult",
        notes: "Membership on hold while travelling for work.",
      },
      {
        key: "ethan",
        firstName: "Ethan",
        lastName: "Brooks",
        email: `ethan.brooks@${DEMO_DOMAIN}`,
        phone: "0400 100 105",
        dateOfBirth: "1990-01-14",
        status: "ACTIVE",
        joinedDaysAgo: 280,
        locations: [{ location: "Riverside Studio", primary: true }],
        disciplines: [{ discipline: "Jujitsu", belt: "Blue", credit: 120 }],
        emergencyContactName: "Claire Brooks",
        emergencyContactPhone: "0400 100 115",
        addressLine: "18 Riverwalk Avenue",
        city: "Fairfield",
        state: "VIC",
        postcode: "3078",
        country: "AU",
        planKey: "adult",
        notes: "Recovering from an ankle sprain (see incidents).",
      },
      {
        key: "ava",
        firstName: "Ava",
        lastName: "Thompson",
        email: null,
        phone: null,
        dateOfBirth: `2011-${String(now.getMonth() + 1).padStart(2, "0")}-14`,
        status: "ACTIVE",
        joinedDaysAgo: 12,
        locations: [{ location: "Northside Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "White" }],
        guardianName: "Rachel Thompson",
        guardianEmail: `rachel.thompson@${DEMO_DOMAIN}`,
        guardianPhone: "0400 100 106",
        guardianRelationship: "Mother",
        emergencyContactName: "Rachel Thompson",
        emergencyContactPhone: "0400 100 106",
        addressLine: "9/40 Plenty Road",
        city: "Preston",
        state: "VIC",
        postcode: "3072",
        country: "AU",
        planKey: "junior",
        notes: "New member - birthday and first month this month.",
      },
      {
        key: "kenji",
        firstName: "Kenji",
        lastName: "Watanabe",
        email: `kenji.watanabe@${DEMO_DOMAIN}`,
        phone: "0400 100 107",
        dateOfBirth: "1981-08-30",
        status: "ACTIVE",
        joinedAtOverride: currentMonthYearsAgo(now, 2, 3),
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [
          { discipline: "Karate", belt: "Brown", credit: 250 },
          { discipline: "Jujitsu", belt: "Brown", credit: 180 },
        ],
        emergencyContactName: "Yuki Watanabe",
        emergencyContactPhone: "0400 100 117",
        addressLine: "44 Spring Road",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        planKey: "adult",
        notes:
          "Long-standing senior student; celebrating a 2-year anniversary.",
      },
      {
        key: "priya",
        firstName: "Priya",
        lastName: "Sharma",
        email: `priya.sharma@${DEMO_DOMAIN}`,
        phone: "0400 100 108",
        dateOfBirth: "1996-06-11",
        status: "ACTIVE",
        joinedDaysAgo: 80,
        locations: [{ location: "Northside Dojo", primary: true }],
        disciplines: [{ discipline: "Jujitsu", belt: "Yellow", credit: 30 }],
        emergencyContactName: "Arjun Sharma",
        emergencyContactPhone: "0400 100 118",
        addressLine: "12/31 Gilbert Road",
        city: "Preston",
        state: "VIC",
        postcode: "3072",
        country: "AU",
        planKey: "payg",
        notes: "Pay-as-you-train plan (attendance-gated weekly billing).",
      },
      {
        key: "oliver",
        firstName: "Oliver",
        lastName: "Bennett",
        email: null,
        phone: null,
        dateOfBirth: "2016-05-20",
        status: "ACTIVE",
        joinedDaysAgo: 300,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "Yellow", credit: 25 }],
        household: "Bennett Family",
        guardianName: "Sarah Bennett",
        guardianEmail: `sarah.bennett@${DEMO_DOMAIN}`,
        guardianPhone: "0400 200 301",
        guardianRelationship: "Mother",
        emergencyContactName: "Sarah Bennett",
        emergencyContactPhone: "0400 200 301",
        addressLine: "16 Rose Street",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        medicalConditions: "Peanut allergy - carries EpiPen in sparring bag.",
        planKey: "junior",
        notes: "Junior karate - needs a guardian signature on file.",
      },
      {
        key: "emma",
        firstName: "Emma",
        lastName: "Bennett",
        email: null,
        phone: null,
        dateOfBirth: "2018-09-02",
        status: "ACTIVE",
        joinedDaysAgo: 200,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "White" }],
        household: "Bennett Family",
        guardianName: "Sarah Bennett",
        guardianEmail: `sarah.bennett@${DEMO_DOMAIN}`,
        guardianPhone: "0400 200 301",
        guardianRelationship: "Mother",
        emergencyContactName: "Sarah Bennett",
        emergencyContactPhone: "0400 200 301",
        addressLine: "16 Rose Street",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        planKey: "junior",
      },
      {
        key: "lucas",
        firstName: "Lucas",
        lastName: "Foster",
        email: null,
        phone: null,
        dateOfBirth: "2015-11-11",
        status: "ACTIVE",
        joinedDaysAgo: 110,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "Orange", credit: 50 }],
        household: "Foster Family",
        guardianName: "David Foster",
        guardianEmail: `david.foster@${DEMO_DOMAIN}`,
        guardianPhone: "0400 200 302",
        guardianRelationship: "Father",
        emergencyContactName: "David Foster",
        emergencyContactPhone: "0400 200 302",
        addressLine: "27 Willow Avenue",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        planKey: "junior",
      },
      {
        key: "daniel",
        firstName: "Daniel",
        lastName: "Kim",
        email: `daniel.kim@${DEMO_DOMAIN}`,
        phone: "0400 100 109",
        dateOfBirth: "1998-12-05",
        status: "ACTIVE",
        trialStage: "CONVERTED",
        convertedDaysAgo: 2,
        joinedDaysAgo: 10,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "White" }],
        emergencyContactName: "Grace Kim",
        emergencyContactPhone: "0400 100 119",
        addressLine: "3/8 Lonsdale Street",
        city: "Springvale",
        state: "VIC",
        postcode: "3171",
        country: "AU",
        planKey: "adult",
        notes: "Trial converted to a membership this month.",
      },
      {
        key: "jordan",
        firstName: "Jordan",
        lastName: "Lee",
        email: `jordan.lee@${DEMO_DOMAIN}`,
        phone: "0400 100 120",
        dateOfBirth: "2001-02-17",
        status: "TRIAL",
        trialStage: "NEW",
        joinedDaysAgo: 3,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: null }],
        emergencyContactName: "Alex Lee",
        emergencyContactPhone: "0400 100 121",
        planKey: undefined,
        notes: "Enquiry from the public booking page - booked a trial class.",
      },
      {
        key: "chloe",
        firstName: "Chloe",
        lastName: "Martin",
        email: `chloe.martin@${DEMO_DOMAIN}`,
        phone: "0400 100 122",
        dateOfBirth: "2009-10-08",
        status: "TRIAL",
        trialStage: "CONTACTED",
        joinedDaysAgo: 12,
        locations: [{ location: "Northside Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: null }],
        guardianName: "Sophie Martin",
        guardianEmail: `sophie.martin@${DEMO_DOMAIN}`,
        guardianPhone: "0400 100 123",
        guardianRelationship: "Mother",
        emergencyContactName: "Sophie Martin",
        emergencyContactPhone: "0400 100 123",
        planKey: undefined,
        notes: "Called to discuss class times; trial class to be scheduled.",
      },
      {
        key: "mateo",
        firstName: "Mateo",
        lastName: "Garcia",
        email: `mateo.garcia@${DEMO_DOMAIN}`,
        phone: "0400 100 124",
        dateOfBirth: "1993-09-19",
        status: "TRIAL",
        trialStage: "FIRST_CLASS",
        joinedDaysAgo: 9,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Jujitsu", belt: null }],
        emergencyContactName: "Lucia Garcia",
        emergencyContactPhone: "0400 100 125",
        planKey: undefined,
        notes: "Attended his first Jujitsu class - follow-up call due.",
      },
      {
        key: "isabella",
        firstName: "Isabella",
        lastName: "Moore",
        email: `isabella.moore@${DEMO_DOMAIN}`,
        phone: "0400 100 126",
        dateOfBirth: "1995-05-27",
        status: "INACTIVE",
        trialStage: "LOST",
        joinedDaysAgo: 45,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: null }],
        emergencyContactName: "Peter Moore",
        emergencyContactPhone: "0400 100 127",
        planKey: undefined,
        notes: "Trial not continued - moved interstate.",
      },
      {
        key: "grace",
        firstName: "Grace",
        lastName: "Wilson",
        email: `grace.wilson@${DEMO_DOMAIN}`,
        phone: "0400 100 128",
        dateOfBirth: "1986-03-12",
        status: "INACTIVE",
        joinedDaysAgo: 470,
        locations: [{ location: "Main Dojo", primary: true }],
        disciplines: [{ discipline: "Karate", belt: "Orange", credit: 50 }],
        emergencyContactName: "Tom Wilson",
        emergencyContactPhone: "0400 100 129",
        planKey: "adultEnded",
        notes: "Paused training after a house move; membership ended.",
      },
      {
        key: "henry",
        firstName: "Henry",
        lastName: "Adams",
        email: `henry.adams@${DEMO_DOMAIN}`,
        phone: "0400 100 130",
        dateOfBirth: "1979-12-01",
        status: "ALUMNI",
        joinedDaysAgo: 650,
        locations: [{ location: "Northside Dojo", primary: true }],
        disciplines: [{ discipline: "Jujitsu", belt: "Yellow", credit: 30 }],
        emergencyContactName: "Liz Adams",
        emergencyContactPhone: "0400 100 131",
        planKey: "adultEnded",
        notes: "Alumni - relocated to Queensland.",
      },
    ];

    const locationLookup = new Map([
      ["Main Dojo", mainDojo],
      ["Northside Dojo", northside],
      ["Riverside Studio", riverside],
    ]);
    const householdLookup = new Map([
      ["Bennett Family", bennettHousehold],
      ["Foster Family", fosterHousehold],
    ]);
    const disciplineLookup = new Map([
      ["Karate", karate],
      ["Jujitsu", jujitsu],
    ]);
    const studentIds = new Map<string, string>();
    const studentRecords = new Map<string, StudentDefinition>();

    for (const definition of demoStudents) {
      const joinedAt =
        definition.joinedAtOverride ??
        addUtcDays(today, -(definition.joinedDaysAgo ?? 30));
      const dateOfBirth = definition.dateOfBirth
        ? new Date(`${definition.dateOfBirth}T00:00:00.000Z`)
        : null;
      const guardianEmail = definition.guardianEmail ?? null;
      const existing = definition.email
        ? await prisma.student.findUnique({
            where: { email: definition.email },
          })
        : await prisma.student.findFirst({
            where: {
              firstName: definition.firstName,
              lastName: definition.lastName,
              guardianEmail,
            },
          });
      const studentData = {
        firstName: definition.firstName,
        lastName: definition.lastName,
        email: definition.email,
        phone: definition.phone,
        dateOfBirth,
        emergencyContactName: definition.emergencyContactName ?? null,
        emergencyContactPhone: definition.emergencyContactPhone ?? null,
        guardianName: definition.guardianName ?? null,
        guardianEmail,
        guardianPhone: definition.guardianPhone ?? null,
        guardianRelationship: definition.guardianRelationship ?? null,
        status: definition.status,
        trialStage: definition.trialStage ?? null,
        convertedAt: definition.convertedDaysAgo
          ? addUtcDays(today, -definition.convertedDaysAgo)
          : null,
        trialBookedFor: null as Date | null,
        trialTrainingTimeId: null as string | null,
        addressLine: definition.addressLine ?? null,
        city: definition.city ?? null,
        state: definition.state ?? null,
        postcode: definition.postcode ?? null,
        country: definition.country ?? null,
        medicalMedications: definition.medicalMedications ?? null,
        medicalConditions: definition.medicalConditions ?? null,
        medicalInjuries: null as string | null,
        notes: definition.notes ?? null,
        emailOptOut: definition.emailOptOut ?? false,
        joinedAt,
        householdId: definition.household
          ? householdLookup.get(definition.household)!.id
          : null,
      };
      const student = existing
        ? await prisma.student.update({
            where: { id: existing.id },
            data: studentData,
          })
        : await prisma.student.create({ data: studentData });
      studentIds.set(definition.key, student.id);
      studentRecords.set(definition.key, definition);

      await prisma.studentLocation.deleteMany({
        where: { studentId: student.id },
      });
      await prisma.studentLocation.createMany({
        data: definition.locations.map((locationLink) => ({
          studentId: student.id,
          locationId: locationLookup.get(locationLink.location)!.id,
          isPrimary: locationLink.primary ?? false,
          joinedAt: student.joinedAt,
        })),
      });
      await prisma.studentDiscipline.deleteMany({
        where: { studentId: student.id },
      });
      await prisma.studentDiscipline.createMany({
        data: definition.disciplines.map((disciplineLink) => ({
          studentId: student.id,
          disciplineId: disciplineLookup.get(disciplineLink.discipline)!.id,
          trainingsCredit: disciplineLink.credit ?? 0,
        })),
      });
    }

    const demoStudentIds = [...studentIds.values()];
    await prisma.studentBelt.deleteMany({
      where: { studentId: { in: demoStudentIds } },
    });
    const beltAwardOverrides: Record<string, Date> = {
      "liam:Karate:Green": addUtcDays(today, -75),
      "sofia:Karate:Orange": addUtcDays(today, -75),
      "noah:Karate:Yellow": addUtcDays(today, -50),
      "maya:Jujitsu:Green": addUtcDays(today, -20),
      "ethan:Jujitsu:Blue": addUtcDays(today, -20),
      "priya:Jujitsu:Yellow": addUtcDays(today, -60),
    };
    const promotedAtEventKeys = new Set([
      "liam:Karate:Green",
      "sofia:Karate:Orange",
      "maya:Jujitsu:Green",
      "ethan:Jujitsu:Blue",
    ]);
    const beltRows: {
      studentId: string;
      beltRangeEntryId: string;
      beltName: string;
      colorHex: string;
      awardedAt: Date;
      notes: string;
      awardedById: string;
    }[] = [];
    for (const definition of demoStudents) {
      const studentId = studentIds.get(definition.key)!;
      const joinedAt =
        definition.joinedAtOverride ??
        addUtcDays(today, -(definition.joinedDaysAgo ?? 30));
      const spanDays = Math.max(
        1,
        Math.floor((today.getTime() - joinedAt.getTime()) / 86_400_000),
      );
      for (const disciplineLink of definition.disciplines) {
        if (!disciplineLink.belt) continue;
        const ladder =
          disciplineLink.discipline === "Karate" ? karateLadder : jujitsuLadder;
        const target = ladder.find(
          (entry) => entry.name === disciplineLink.belt,
        );
        if (!target) continue;
        const targetOverride =
          beltAwardOverrides[
            `${definition.key}:${disciplineLink.discipline}:${target.name}`
          ];
        for (const entry of ladder.filter(
          (candidate) => candidate.order <= target.order,
        )) {
          const belt = beltLookup.get(
            `${disciplineLink.discipline}:${entry.name}`,
          )!;
          let awardedAt: Date;
          if (targetOverride) {
            awardedAt =
              entry.name === target.name
                ? targetOverride
                : addUtcDays(
                    targetOverride,
                    -(target.order - entry.order) * 30,
                  );
            if (awardedAt.getTime() <= joinedAt.getTime()) {
              awardedAt = addUtcDays(joinedAt, 1);
            }
          } else {
            const awardedOffset =
              1 +
              Math.floor(
                ((entry.order + 0.5) / (target.order + 1)) * spanDays * 0.85,
              );
            awardedAt = addUtcDays(
              joinedAt,
              Math.min(spanDays - 1, awardedOffset),
            );
          }
          beltRows.push({
            studentId,
            beltRangeEntryId: belt.id,
            beltName: belt.name,
            colorHex: belt.colorHex,
            awardedAt,
            notes:
              entry.order === 0
                ? "Starting rank"
                : targetOverride &&
                    entry.name === target.name &&
                    promotedAtEventKeys.has(
                      `${definition.key}:${disciplineLink.discipline}:${entry.name}`,
                    )
                  ? "Promoted at the grading event"
                  : "Graded by the instructor panel",
            awardedById: admin.id,
          });
        }
      }
    }
    if (beltRows.length > 0) {
      await prisma.studentBelt.createMany({ data: beltRows });
    }

    // Tie the two booked trials to real upcoming/past sessions.
    const jordanStudentId = studentIds.get("jordan")!;
    const jordanBooking = sessions.find(
      (session) =>
        session.courseId === courses.karateFundamentals.id &&
        session.date > today &&
        session.status === "SCHEDULED",
    );
    if (jordanBooking) {
      const slot = trainingTimes.get(
        `${jordanBooking.courseId}:${jordanBooking.date.getUTCDay()}:${jordanBooking.startTime}`,
      );
      await prisma.student.update({
        where: { id: jordanStudentId },
        data: {
          trialBookedFor: jordanBooking.date,
          trialTrainingTimeId: slot?.id ?? null,
          notes: `Booked via website for Karate Fundamentals on ${isoDateUtc(jordanBooking.date)} at ${jordanBooking.startTime}.`,
        },
      });
    }
    const mateoStudentId = studentIds.get("mateo")!;
    const mateoBooking = [...sessions]
      .reverse()
      .find(
        (session) =>
          session.courseId === courses.jujitsuGround.id &&
          session.date < today &&
          session.status === "SCHEDULED",
      );
    let mateoSessionId: string | null = null;
    if (mateoBooking) {
      const slot = trainingTimes.get(
        `${mateoBooking.courseId}:${mateoBooking.date.getUTCDay()}:${mateoBooking.startTime}`,
      );
      await prisma.student.update({
        where: { id: mateoStudentId },
        data: {
          trialBookedFor: mateoBooking.date,
          trialTrainingTimeId: slot?.id ?? null,
          notes: `Booked via website for Jujitsu Ground Game on ${isoDateUtc(mateoBooking.date)} at ${mateoBooking.startTime}. Attended first class.`,
        },
      });
      mateoSessionId = mateoBooking.id;
    }

    await prisma.attendance.deleteMany({
      where: { studentId: { in: demoStudentIds } },
    });
    const sessionCourseById = new Map(
      Object.values(courses).map((course) => [course.id, course]),
    );
    const studentIndexByKey = new Map(
      demoStudents.map((student, index) => [student.key, index]),
    );
    const attendanceRows: {
      sessionId: string;
      studentId: string;
      status: "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";
      source: string;
      markedById: string;
      markedAt: Date;
    }[] = [];
    const pastSessions = sessions.filter(
      (session) => session.date < today && session.status === "SCHEDULED",
    );
    for (const [sessionIndex, session] of pastSessions.entries()) {
      const course = sessionCourseById.get(session.courseId)!;
      for (const definition of demoStudents) {
        if (definition.status !== "ACTIVE" && definition.status !== "TRIAL") {
          continue;
        }
        if (definition.trialStage && definition.key !== "mateo") {
          if (definition.key !== "daniel") continue;
        }
        if (
          definition.key === "daniel" &&
          session.date < addUtcDays(today, -9)
        ) {
          continue;
        }
        const joinedAt =
          definition.joinedAtOverride ??
          addUtcDays(today, -(definition.joinedDaysAgo ?? 30));
        if (session.date <= joinedAt) continue;
        if (
          !definition.locations.some(
            (link) =>
              locationLookup.get(link.location)!.id === session.locationId,
          )
        ) {
          continue;
        }
        if (
          !definition.disciplines.some(
            (link) =>
              disciplineLookup.get(link.discipline)!.id === course.disciplineId,
          )
        ) {
          continue;
        }
        if (definition.atRisk && session.date > addUtcDays(today, -21)) {
          continue;
        }
        if (
          definition.key === "sofia" &&
          session.date > addUtcDays(today, -10)
        ) {
          continue;
        }
        if (definition.key === "mateo") {
          if (session.id !== mateoSessionId) continue;
          attendanceRows.push({
            sessionId: session.id,
            studentId: studentIds.get(definition.key)!,
            status: "PRESENT",
            source: "MANUAL",
            markedById: admin.id,
            markedAt: new Date(session.date.getTime() + 19 * 3_600_000),
          });
          continue;
        }
        const studentIndex = studentIndexByKey.get(definition.key) ?? 0;
        const score =
          (studentIndex * 7 + sessionIndex * 13 + session.date.getUTCDate()) %
          12;
        let status: "PRESENT" | "LATE" | "EXCUSED" | "ABSENT";
        if (definition.key === "maya" || definition.key === "kenji") {
          status = score === 0 ? "LATE" : score === 1 ? "EXCUSED" : "PRESENT";
        } else if (score <= 6) {
          status = "PRESENT";
        } else if (score === 7 || score === 8) {
          status = "LATE";
        } else if (score === 9) {
          status = "EXCUSED";
        } else {
          status = "ABSENT";
        }
        attendanceRows.push({
          sessionId: session.id,
          studentId: studentIds.get(definition.key)!,
          status,
          source: "MANUAL",
          markedById: score % 2 === 0 ? admin.id : coachUser.id,
          markedAt: new Date(session.date.getTime() + 19 * 3_600_000),
        });
      }
    }
    // Today's sessions at the Main Dojo show a couple of QR check-ins so the
    // check-in screen and attendance workspace have live state.
    const todayMainSessions = sessions.filter(
      (session) =>
        session.date.getTime() === today.getTime() &&
        session.locationId === mainDojo.id &&
        session.status === "SCHEDULED",
    );
    for (const [todayIndex, session] of todayMainSessions.entries()) {
      const course = sessionCourseById.get(session.courseId)!;
      const candidates = demoStudents.filter(
        (definition) =>
          definition.status === "ACTIVE" &&
          !definition.trialStage &&
          definition.locations.some((link) => link.location === "Main Dojo") &&
          definition.disciplines.some(
            (link) =>
              disciplineLookup.get(link.discipline)!.id === course.disciplineId,
          ),
      );
      for (const definition of candidates.slice(0, todayIndex === 0 ? 2 : 1)) {
        attendanceRows.push({
          sessionId: session.id,
          studentId: studentIds.get(definition.key)!,
          status: "PRESENT",
          source: "CHECKIN",
          markedById: admin.id,
          markedAt: new Date(now.getTime() - 20 * 60_000),
        });
      }
    }
    if (attendanceRows.length > 0) {
      await prisma.attendance.createMany({
        data: attendanceRows,
        skipDuplicates: true,
      });
    }

    console.log("Seeding demo membership plans, enrollments and invoices...");
    const planDefinitions = [
      {
        name: "Adult Karate & Jujitsu Unlimited",
        description:
          "Unlimited classes across all locations for teens and adults.",
        planType: "RECURRING" as const,
        billingPeriod: "MONTHLY" as const,
        priceCents: 18000,
        isActive: true,
        chargeOnlyWithAttendance: false,
      },
      {
        name: "Junior Karate",
        description: "One junior Karate class per week plus belt gradings.",
        planType: "RECURRING" as const,
        billingPeriod: "MONTHLY" as const,
        priceCents: 9500,
        isActive: true,
        chargeOnlyWithAttendance: false,
      },
      {
        name: "Pay-as-you-train Jujitsu",
        description:
          "Weekly billing only for weeks with at least one attended class.",
        planType: "RECURRING" as const,
        billingPeriod: "WEEKLY" as const,
        priceCents: 3500,
        isActive: true,
        chargeOnlyWithAttendance: true,
      },
      {
        name: "Grading fee",
        description: "One-off belt grading assessment fee.",
        planType: "ITEM" as const,
        billingPeriod: null,
        priceCents: 6500,
        isActive: true,
        chargeOnlyWithAttendance: false,
      },
      {
        name: "Uniform & belt set",
        description: "Club gi and first belt set.",
        planType: "ITEM" as const,
        billingPeriod: null,
        priceCents: 8500,
        isActive: true,
        chargeOnlyWithAttendance: false,
      },
      {
        name: "Legacy Family Plan",
        description: "Retired plan kept for historical records.",
        planType: "RECURRING" as const,
        billingPeriod: "MONTHLY" as const,
        priceCents: 13000,
        isActive: false,
        chargeOnlyWithAttendance: false,
      },
    ];
    const plans = new Map<
      string,
      { id: string; name: string; priceCents: number; planType: string }
    >();
    for (const definition of planDefinitions) {
      const plan = await prisma.membershipPlan.upsert({
        where: { name: definition.name },
        update: { ...definition },
        create: { ...definition },
      });
      plans.set(definition.name, plan);
    }
    const adultPlan = plans.get("Adult Karate & Jujitsu Unlimited")!;
    const juniorPlan = plans.get("Junior Karate")!;
    const paygPlan = plans.get("Pay-as-you-train Jujitsu")!;
    const gradingPlan = plans.get("Grading fee")!;
    const uniformPlan = plans.get("Uniform & belt set")!;

    const enrollmentByStudent = new Map<
      string,
      { id: string; planId: string; name: string; priceCents: number }
    >();
    async function ensureEnrollment(input: {
      studentKey: string;
      plan: { id: string; name: string; priceCents: number };
      status: "ACTIVE" | "PAUSED" | "ENDED";
      startDate: Date;
      nextInvoiceDate?: Date | null;
      endDate?: Date | null;
      pausedAt?: Date | null;
      pauseReason?: string | null;
      resumeAt?: Date | null;
    }) {
      const studentId = studentIds.get(input.studentKey)!;
      const existing = await prisma.enrollment.findFirst({
        where: {
          studentId,
          planId: input.plan.id,
        },
      });
      const data = {
        status: input.status,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        nextInvoiceDate: input.nextInvoiceDate ?? null,
        pausedAt: input.pausedAt ?? null,
        pauseReason: input.pauseReason ?? null,
        resumeAt: input.resumeAt ?? null,
      };
      const enrollment = existing
        ? await prisma.enrollment.update({
            where: { id: existing.id },
            data,
          })
        : await prisma.enrollment.create({
            data: {
              studentId,
              planId: input.plan.id,
              ...data,
            },
          });
      enrollmentByStudent.set(input.studentKey, {
        id: enrollment.id,
        planId: input.plan.id,
        name: input.plan.name,
        priceCents: input.plan.priceCents,
      });
    }
    await ensureEnrollment({
      studentKey: "liam",
      plan: adultPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 5, 1),
      nextInvoiceDate: addUtcDays(today, 12),
    });
    await ensureEnrollment({
      studentKey: "maya",
      plan: adultPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 5, 1),
      nextInvoiceDate: addUtcDays(today, 9),
    });
    await ensureEnrollment({
      studentKey: "noah",
      plan: adultPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 3, 1),
      nextInvoiceDate: addUtcDays(today, 15),
    });
    await ensureEnrollment({
      studentKey: "sofia",
      plan: adultPlan,
      status: "PAUSED",
      startDate: monthDate(now, 4, 1),
      nextInvoiceDate: addUtcDays(today, 14),
      pausedAt: addUtcDays(today, -10),
      pauseReason: "Travelling for work - returning in two weeks.",
      resumeAt: addUtcDays(today, 14),
    });
    await ensureEnrollment({
      studentKey: "ethan",
      plan: adultPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 4, 1),
      nextInvoiceDate: addUtcDays(today, 11),
    });
    await ensureEnrollment({
      studentKey: "ava",
      plan: juniorPlan,
      status: "ACTIVE",
      startDate: addUtcDays(today, -10),
      nextInvoiceDate: addUtcDays(today, 20),
    });
    await ensureEnrollment({
      studentKey: "kenji",
      plan: adultPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 5, 1),
      nextInvoiceDate: addUtcDays(today, 8),
    });
    await ensureEnrollment({
      studentKey: "priya",
      plan: paygPlan,
      status: "ACTIVE",
      startDate: addUtcDays(today, -45),
      nextInvoiceDate: addUtcDays(today, 5),
    });
    await ensureEnrollment({
      studentKey: "oliver",
      plan: juniorPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 4, 1),
      nextInvoiceDate: addUtcDays(today, 13),
    });
    await ensureEnrollment({
      studentKey: "emma",
      plan: juniorPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 3, 1),
      nextInvoiceDate: addUtcDays(today, 13),
    });
    await ensureEnrollment({
      studentKey: "lucas",
      plan: juniorPlan,
      status: "ACTIVE",
      startDate: monthDate(now, 2, 1),
      nextInvoiceDate: addUtcDays(today, 16),
    });
    await ensureEnrollment({
      studentKey: "daniel",
      plan: adultPlan,
      status: "ACTIVE",
      startDate: addUtcDays(today, -8),
      nextInvoiceDate: addUtcDays(today, 22),
    });
    await ensureEnrollment({
      studentKey: "grace",
      plan: adultPlan,
      status: "ENDED",
      startDate: monthDate(now, 5, 1),
      endDate: addUtcDays(today, -45),
    });
    await ensureEnrollment({
      studentKey: "henry",
      plan: adultPlan,
      status: "ENDED",
      startDate: monthDate(now, 5, 1),
      endDate: addUtcDays(today, -120),
    });

    await prisma.invoice.deleteMany({
      where: {
        id: { startsWith: "demo-invoice-" },
      },
    });

    let invoiceNumber = DEMO_INVOICE_MIN;
    async function createInvoice(input: {
      studentKey: string;
      enrollmentKey?: string;
      description: string;
      unitPriceCents: number;
      quantity?: number;
      issueDate: Date;
      dueDate: Date;
      status: "OPEN" | "PAID" | "VOID";
      locationId?: string | null;
      notes?: string | null;
      payments?: {
        amountCents: number;
        method: "CASH" | "BANK_TRANSFER" | "CARD_TERMINAL" | "OTHER";
        paidAt: Date;
        reference?: string | null;
      }[];
    }) {
      const enrollment = input.enrollmentKey
        ? enrollmentByStudent.get(input.enrollmentKey)
        : undefined;
      const quantity = input.quantity ?? 1;
      const number = invoiceNumber++;
      return prisma.invoice.create({
        data: {
          id: `demo-invoice-${number}`,
          number,
          studentId: studentIds.get(input.studentKey)!,
          enrollmentId: enrollment?.id ?? null,
          locationId: input.locationId ?? null,
          status: input.status,
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          taxCents: 0,
          taxLabel: null,
          notes: input.notes ?? null,
          createdById: admin.id,
          items: {
            create: [
              {
                description: input.description,
                quantity,
                unitPriceCents: input.unitPriceCents,
              },
            ],
          },
          payments: input.payments
            ? {
                create: input.payments.map((payment) => ({
                  amountCents: payment.amountCents,
                  method: payment.method,
                  paidAt: payment.paidAt,
                  reference: payment.reference ?? null,
                  recordedById: frontDeskUser.id,
                })),
              }
            : undefined,
        },
      });
    }
    const monthlyMembers: {
      studentKey: string;
      planName: "adult" | "junior";
      amountCents: number;
      monthsBack: number;
    }[] = [
      {
        studentKey: "liam",
        planName: "adult",
        amountCents: 18000,
        monthsBack: 6,
      },
      {
        studentKey: "maya",
        planName: "adult",
        amountCents: 18000,
        monthsBack: 6,
      },
      {
        studentKey: "kenji",
        planName: "adult",
        amountCents: 18000,
        monthsBack: 6,
      },
      {
        studentKey: "ethan",
        planName: "adult",
        amountCents: 18000,
        monthsBack: 5,
      },
      {
        studentKey: "noah",
        planName: "adult",
        amountCents: 18000,
        monthsBack: 4,
      },
      {
        studentKey: "sofia",
        planName: "adult",
        amountCents: 18000,
        monthsBack: 5,
      },
      {
        studentKey: "oliver",
        planName: "junior",
        amountCents: 9500,
        monthsBack: 5,
      },
      {
        studentKey: "emma",
        planName: "junior",
        amountCents: 9500,
        monthsBack: 4,
      },
      {
        studentKey: "lucas",
        planName: "junior",
        amountCents: 9500,
        monthsBack: 3,
      },
    ];
    for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo--) {
      const monthMembers = monthlyMembers.filter(
        (member) => member.monthsBack > monthsAgo,
      );
      for (const [memberIndex, member] of monthMembers.entries()) {
        if (monthsAgo === 0 && memberIndex > 2) continue;
        const issueDate = monthDate(now, monthsAgo, 1, 0);
        const candidatePaidAt = monthDate(
          now,
          monthsAgo,
          3 + (memberIndex % 5),
          11,
        );
        const paidAt = new Date(
          Math.min(candidatePaidAt.getTime(), now.getTime() - 60_000),
        );
        await createInvoice({
          studentKey: member.studentKey,
          enrollmentKey: member.studentKey,
          description:
            member.planName === "adult"
              ? "Adult Karate & Jujitsu Unlimited - monthly"
              : "Junior Karate - monthly",
          unitPriceCents: member.amountCents,
          issueDate,
          dueDate: addUtcDays(issueDate, 14),
          status: "PAID",
          payments: [
            {
              amountCents: member.amountCents,
              method:
                memberIndex % 3 === 0
                  ? "CARD_TERMINAL"
                  : memberIndex % 3 === 1
                    ? "BANK_TRANSFER"
                    : "CASH",
              paidAt,
              reference:
                memberIndex % 3 === 1
                  ? `TRF-${900 + monthsAgo}${memberIndex}`
                  : null,
            },
          ],
        });
      }
    }
    await createInvoice({
      studentKey: "noah",
      enrollmentKey: "noah",
      description: "Adult Karate & Jujitsu Unlimited - monthly",
      unitPriceCents: 18000,
      issueDate: addUtcDays(today, -26),
      dueDate: addUtcDays(today, -12),
      status: "OPEN",
      notes: "Partial payment received at the front desk.",
      payments: [
        {
          amountCents: 5000,
          method: "BANK_TRANSFER",
          paidAt: addUtcDays(today, -15),
          reference: "TRF-88120",
        },
      ],
    });
    await createInvoice({
      studentKey: "ethan",
      enrollmentKey: "ethan",
      description: "Adult Karate & Jujitsu Unlimited - monthly",
      unitPriceCents: 18000,
      issueDate: addUtcDays(today, -22),
      dueDate: addUtcDays(today, -8),
      status: "OPEN",
      notes: "Overdue - payment reminder sent.",
    });
    await createInvoice({
      studentKey: "ava",
      enrollmentKey: "ava",
      description: "Junior Karate - monthly",
      unitPriceCents: 9500,
      issueDate: addUtcDays(today, -9),
      dueDate: addUtcDays(today, 5),
      status: "OPEN",
    });
    await createInvoice({
      studentKey: "priya",
      enrollmentKey: "priya",
      description: "Pay-as-you-train Jujitsu - weekly",
      unitPriceCents: 3500,
      issueDate: addUtcDays(today, -4),
      dueDate: addUtcDays(today, 3),
      status: "OPEN",
    });
    await createInvoice({
      studentKey: "maya",
      description: "Karate grading fee - purple belt assessment",
      unitPriceCents: gradingPlan.priceCents,
      issueDate: addUtcDays(today, -2),
      dueDate: addUtcDays(today, 12),
      status: "OPEN",
      locationId: mainDojo.id,
    });
    await createInvoice({
      studentKey: "liam",
      description: "Club uniform and green belt set",
      unitPriceCents: uniformPlan.priceCents,
      issueDate: addUtcDays(today, -35),
      dueDate: addUtcDays(today, -21),
      status: "PAID",
      locationId: mainDojo.id,
      payments: [
        {
          amountCents: uniformPlan.priceCents,
          method: "CASH",
          paidAt: addUtcDays(today, -30),
          reference: null,
        },
      ],
    });
    await createInvoice({
      studentKey: "oliver",
      enrollmentKey: "oliver",
      description: "Junior Karate - monthly (duplicate)",
      unitPriceCents: 9500,
      issueDate: addUtcDays(today, -40),
      dueDate: addUtcDays(today, -26),
      status: "VOID",
      notes: "Duplicate invoice - voided at the front desk.",
    });
    await createInvoice({
      studentKey: "daniel",
      enrollmentKey: "daniel",
      description: "Adult Karate & Jujitsu Unlimited - first month",
      unitPriceCents: 18000,
      issueDate: addUtcDays(today, -8),
      dueDate: addUtcDays(today, 6),
      status: "OPEN",
    });
    await createInvoice({
      studentKey: "grace",
      enrollmentKey: "grace",
      description: "Final membership invoice",
      unitPriceCents: 18000,
      issueDate: addUtcDays(today, -60),
      dueDate: addUtcDays(today, -46),
      status: "PAID",
      payments: [
        {
          amountCents: 18000,
          method: "CARD_TERMINAL",
          paidAt: addUtcDays(today, -58),
          reference: null,
        },
      ],
    });

    console.log("Seeding demo gradings, agreements, incidents...");
    const gradingEventNames = [
      "[Demo] Autumn Karate grading",
      "[Demo] Upcoming Karate grading",
      "[Demo] Jujitsu grading",
    ];
    await prisma.gradingEvent.deleteMany({
      where: { name: { in: gradingEventNames } },
    });
    const karateYellow = beltLookup.get("Karate:Yellow")!;
    const karateOrange = beltLookup.get("Karate:Orange")!;
    const karateGreen = beltLookup.get("Karate:Green")!;
    const karateBlue = beltLookup.get("Karate:Blue")!;
    const karatePurple = beltLookup.get("Karate:Purple")!;
    const karateRed = beltLookup.get("Karate:Red")!;
    const jujitsuGreen = beltLookup.get("Jujitsu:Green")!;
    const jujitsuBlue = beltLookup.get("Jujitsu:Blue")!;

    await prisma.gradingEvent.create({
      data: {
        disciplineId: karate.id,
        name: "[Demo] Autumn Karate grading",
        date: addUtcDays(today, -75),
        locationId: mainDojo.id,
        status: "CLOSED",
        notes: "Successful grading day - two promotions; one student absent.",
        createdById: admin.id,
        students: {
          create: [
            {
              studentId: studentIds.get("liam")!,
              targetBeltRangeEntryId: karateGreen.id,
              outcome: "PROMOTED",
            },
            {
              studentId: studentIds.get("sofia")!,
              targetBeltRangeEntryId: karateOrange.id,
              outcome: "PROMOTED",
            },
            {
              studentId: studentIds.get("noah")!,
              targetBeltRangeEntryId: karateYellow.id,
              outcome: "ABSENT",
            },
          ],
        },
      },
    });
    await prisma.gradingEvent.create({
      data: {
        disciplineId: karate.id,
        name: "[Demo] Upcoming Karate grading",
        date: addUtcDays(today, 12),
        locationId: mainDojo.id,
        status: "OPEN",
        notes:
          "Eligible students invited; registration closes one week before.",
        createdById: admin.id,
        students: {
          create: [
            {
              studentId: studentIds.get("maya")!,
              targetBeltRangeEntryId: karatePurple.id,
              outcome: "PENDING",
            },
            {
              studentId: studentIds.get("kenji")!,
              targetBeltRangeEntryId: karateRed.id,
              outcome: "PENDING",
            },
            {
              studentId: studentIds.get("liam")!,
              targetBeltRangeEntryId: karateBlue.id,
              outcome: "PENDING",
            },
            {
              studentId: studentIds.get("noah")!,
              targetBeltRangeEntryId: karateOrange.id,
              outcome: "PENDING",
            },
            {
              studentId: studentIds.get("oliver")!,
              targetBeltRangeEntryId: karateOrange.id,
              outcome: "PENDING",
            },
          ],
        },
      },
    });
    await prisma.gradingEvent.create({
      data: {
        disciplineId: jujitsu.id,
        name: "[Demo] Jujitsu grading",
        date: addUtcDays(today, -20),
        locationId: mainDojo.id,
        status: "CLOSED",
        notes: "Two students promoted; one absent due to illness.",
        createdById: admin.id,
        students: {
          create: [
            {
              studentId: studentIds.get("maya")!,
              targetBeltRangeEntryId: jujitsuGreen.id,
              outcome: "PROMOTED",
            },
            {
              studentId: studentIds.get("ethan")!,
              targetBeltRangeEntryId: jujitsuBlue.id,
              outcome: "PROMOTED",
            },
            {
              studentId: studentIds.get("priya")!,
              targetBeltRangeEntryId: jujitsuGreen.id,
              outcome: "ABSENT",
            },
          ],
        },
      },
    });

    await prisma.studentAgreement.deleteMany({
      where: { studentId: { in: demoStudentIds } },
    });
    const privacyDocument = agreementDocuments.get(
      "Privacy information notice",
    )!;
    const consentDocument = agreementDocuments.get(
      "Informed consent — contact sport",
    )!;
    const agreementRows: {
      studentId: string;
      documentId: string;
      version: number;
      signedAt: Date;
      signedByName: string;
      method: "PORTAL" | "STAFF";
      recordedById: string | null;
    }[] = [];
    for (const [studentKey, signedCount] of [
      ["liam", 3],
      ["maya", 3],
      ["ethan", 3],
      ["kenji", 3],
      ["noah", 2],
      ["ava", 1],
    ] as const) {
      const documents = [privacyDocument, consentDocument, safetyDocument];
      for (const [documentIndex, document] of documents
        .slice(0, signedCount)
        .entries()) {
        agreementRows.push({
          studentId: studentIds.get(studentKey)!,
          documentId: document.id,
          version: document.version,
          signedAt: addUtcDays(today, -(20 - documentIndex * 4)),
          signedByName:
            studentKey === "ava"
              ? "Rachel Thompson"
              : `${studentRecords.get(studentKey)!.firstName} ${studentRecords.get(studentKey)!.lastName}`,
          method: studentKey === "ava" ? "STAFF" : "PORTAL",
          recordedById: studentKey === "ava" ? admin.id : null,
        });
      }
    }
    // Bennett children: one current consent, one stale safety signature and
    // one unsigned privacy notice to demonstrate every compliance state.
    agreementRows.push(
      {
        studentId: studentIds.get("oliver")!,
        documentId: consentDocument.id,
        version: consentDocument.version,
        signedAt: addUtcDays(today, -25),
        signedByName: "Sarah Bennett",
        method: "STAFF",
        recordedById: admin.id,
      },
      {
        studentId: studentIds.get("oliver")!,
        documentId: safetyDocument.id,
        version: 0,
        signedAt: addUtcDays(today, -150),
        signedByName: "Sarah Bennett",
        method: "PORTAL",
        recordedById: null,
      },
      {
        studentId: studentIds.get("emma")!,
        documentId: privacyDocument.id,
        version: privacyDocument.version,
        signedAt: addUtcDays(today, -18),
        signedByName: "Sarah Bennett",
        method: "STAFF",
        recordedById: admin.id,
      },
      {
        studentId: studentIds.get("lucas")!,
        documentId: privacyDocument.id,
        version: privacyDocument.version,
        signedAt: addUtcDays(today, -12),
        signedByName: "David Foster",
        method: "STAFF",
        recordedById: admin.id,
      },
      {
        studentId: studentIds.get("lucas")!,
        documentId: consentDocument.id,
        version: consentDocument.version,
        signedAt: addUtcDays(today, -12),
        signedByName: "David Foster",
        method: "STAFF",
        recordedById: admin.id,
      },
    );
    await prisma.studentAgreement.createMany({ data: agreementRows });

    const incidentTitles = [
      "[Demo] Jammed finger during pad work",
      "[Demo] Loose mat corner taped",
      "[Demo] Ankle sprain at Riverside",
      "[Demo] Bruised knee during drills",
    ];
    await prisma.incident.deleteMany({
      where: { title: { in: incidentTitles } },
    });
    await prisma.incident.createMany({
      data: [
        {
          studentId: studentIds.get("oliver")!,
          locationId: mainDojo.id,
          occurredAt: addUtcDays(today, -2),
          title: incidentTitles[0]!,
          description:
            "Oliver caught a finger on a kicking pad during partner drills.",
          injuryDescription: "Mild swelling to the left little finger.",
          severity: "MINOR",
          treatmentGiven: "Ice pack applied for 10 minutes; buddy strapped.",
          medicalAttentionRequired: false,
          actionsTaken:
            "Guardian notified by phone. Instructor reviewed pad-holding technique with the group.",
          status: "OPEN",
          reportedById: coachUser.id,
        },
        {
          studentId: null,
          locationId: northside.id,
          occurredAt: addUtcDays(today, -20),
          title: incidentTitles[1]!,
          description:
            "A corner of the training mat had lifted, creating a trip hazard.",
          injuryDescription: null,
          severity: "MINOR",
          treatmentGiven: null,
          medicalAttentionRequired: false,
          actionsTaken:
            "Mat re-taped and checked by the head instructor. Replacement mat ordered.",
          status: "CLOSED",
          closedAt: addUtcDays(today, -18),
          reportedById: admin.id,
        },
        {
          studentId: studentIds.get("ethan")!,
          locationId: riverside.id,
          occurredAt: addUtcDays(today, -5),
          title: incidentTitles[2]!,
          description:
            "Ethan rolled his ankle while practising takedown entries.",
          injuryDescription:
            "Swelling and bruising around the right lateral ankle.",
          severity: "SERIOUS",
          treatmentGiven:
            "RICE protocol applied; foot elevated; crutches supplied.",
          medicalAttentionRequired: true,
          actionsTaken:
            "Referred to a physiotherapy clinic. Guardian/emergency contact notified; injury report form completed.",
          status: "OPEN",
          reportedById: admin.id,
        },
        {
          studentId: studentIds.get("lucas")!,
          locationId: mainDojo.id,
          occurredAt: addUtcDays(today, -14),
          title: incidentTitles[3]!,
          description:
            "Lucas knocked his knee against a pad frame while stepping through a drill.",
          injuryDescription: "Bruising and mild swelling above the left knee.",
          severity: "MODERATE",
          treatmentGiven: "Ice pack and compression bandage applied.",
          medicalAttentionRequired: false,
          actionsTaken:
            "Guardian notified at pickup. Student rested for the remainder of the class and returned to light drills.",
          status: "CLOSED",
          closedAt: addUtcDays(today, -12),
          reportedById: coachUser.id,
        },
      ],
    });
    const demoIncidentRecords = await prisma.incident.findMany({
      where: { title: { in: incidentTitles } },
      select: { id: true, title: true },
    });
    const incidentIdByTitle = new Map(
      demoIncidentRecords.map((incident) => [incident.title, incident.id]),
    );

    console.log(
      "Seeding demo learning pages, learner accounts and portal links...",
    );
    const learningPageDefinitions = [
      {
        key: "welcome",
        kind: "CONTENT" as const,
        title: "Welcome to Sakura Martial Arts",
        menuLabel: "Welcome",
        slug: "welcome",
        summary:
          "Start here for dojo etiquette, how gradings work and what to bring to class.",
        status: "PUBLISHED" as const,
        isHome: true,
        showInMenu: false,
        parentKey: null as string | null,
        sortOrder: 0,
        body: `# Welcome to the dojo

We are glad you are here. This page is the home for members and families.

## What to bring
- Clean training uniform (gi) and a water bottle
- Belt and grading book
- Any approved protective gear for sparring

## How gradings work
Belt progress is based on **attendance**, **technique** and **respect**. Your instructor will tell you when you are ready to grade.

| Belt | Typical focus |
| --- | --- |
| White | Dojo etiquette, basic stances and breakfalls |
| Yellow | First kata and safe falling |
| Orange to Green | Stronger kata, combinations and controlled sparring |

> If you are ever unsure about a technique, ask your instructor before practising it at home.
`,
        rules: [] as { discipline: string; minimumBelt: string | null }[],
      },
      {
        key: "curriculum",
        kind: "GROUP" as const,
        title: "Curriculum",
        menuLabel: "Curriculum",
        slug: null as string | null,
        summary: "Techniques, kata and ground skills by rank.",
        status: "PUBLISHED" as const,
        isHome: false,
        showInMenu: true,
        parentKey: null as string | null,
        sortOrder: 10,
        body: "",
        rules: [],
      },
      {
        key: "karateBasics",
        kind: "CONTENT" as const,
        title: "Karate: white to yellow belt",
        menuLabel: "Karate basics",
        slug: "karate-white-to-yellow",
        summary:
          "Your first steps on the Karate mat: stances, blocks, strikes and the first kata.",
        status: "PUBLISHED" as const,
        isHome: false,
        showInMenu: true,
        parentKey: "curriculum",
        sortOrder: 10,
        body: `# Karate: white to yellow belt

## Core stances
- **Zenkutsu dachi** - long forward stance
- **Kokutsu dachi** - back stance
- **Kiba dachi** - horse stance

## Blocks and strikes
1. Age uke (rising block)
2. Soto uke (outside block)
3. Uchi uke (inside block)
4. Gedan barai (low sweep)
5. Oi zuki (lunge punch)

## First kata: Taikyoku Shodan
Practise slowly at home, focusing on turns and balance. Ask an instructor to check your stance before speed.

> Remember: no jewellery on the mat, and stop immediately if your partner taps or says stop.
`,
        rules: [{ discipline: "Karate", minimumBelt: "White" }],
      },
      {
        key: "advancedKata",
        kind: "CONTENT" as const,
        title: "Advanced kata & bunkai",
        menuLabel: "Advanced kata",
        slug: "advanced-kata",
        summary:
          "Senior Karate material: Heian Godan, Bassai Dai and practical bunkai.",
        status: "PUBLISHED" as const,
        isHome: false,
        showInMenu: true,
        parentKey: "curriculum",
        sortOrder: 20,
        body: `# Advanced kata & bunkai

This material is for **Blue belt and above** in Karate (selected students may be granted early access by an instructor).

## Kata list
- Heian Nidan, Sandan, Yondan and Godan
- Tekki Shodan
- Bassai Dai

## Bunkai practice
Work with a partner at slow speed. Agree the attack and the stop signal before starting.

> Bunkai is application, not fighting. Control the distance and protect your partner.
`,
        rules: [{ discipline: "Karate", minimumBelt: "Blue" }],
      },
      {
        key: "jujitsuGround",
        kind: "CONTENT" as const,
        title: "Jujitsu: ground fundamentals",
        menuLabel: "Jujitsu ground",
        slug: "jujitsu-ground-fundamentals",
        summary:
          "Breakfalls, guard posture, escapes and safe training habits on the mats.",
        status: "PUBLISHED" as const,
        isHome: false,
        showInMenu: true,
        parentKey: "curriculum",
        sortOrder: 30,
        body: `# Jujitsu: ground fundamentals

## Breakfalls first
Never skip breakfalls. They are your first defence against a hard mat.

## Guard and escapes
- Shrimp to recover the guard
- Frame at the hips and shoulders, never at the neck
- Tap early when learning a new submission

## Safe training rules
- Trim fingernails and remove watches and jewellery
- No slamming or neck cranks in beginner classes
- Tap twice loudly or say **"tap"** to stop immediately
`,
        rules: [{ discipline: "Jujitsu", minimumBelt: "White" }],
      },
      {
        key: "dojoLife",
        kind: "GROUP" as const,
        title: "Dojo life",
        menuLabel: "Dojo life",
        slug: null as string | null,
        summary: "Timetables, events and community information.",
        status: "PUBLISHED" as const,
        isHome: false,
        showInMenu: true,
        parentKey: null as string | null,
        sortOrder: 20,
        body: "",
        rules: [],
      },
      {
        key: "etiquette",
        kind: "CONTENT" as const,
        title: "Dojo etiquette",
        menuLabel: "Etiquette",
        slug: "dojo-etiquette",
        summary:
          "Simple habits that keep the dojo safe and welcoming for everyone.",
        status: "PUBLISHED" as const,
        isHome: false,
        showInMenu: true,
        parentKey: "dojoLife",
        sortOrder: 10,
        body: `# Dojo etiquette

1. Bow when entering and leaving the training floor.
2. Arrive five minutes early and be ready on time.
3. Keep water bottles off the mat area.
4. Help tidy mats and pads after the final class.
5. Treat every training partner with respect - we all learn at different speeds.
`,
        rules: [],
      },
    ];
    const learningPageIds = new Map<string, string>();
    for (const definition of learningPageDefinitions) {
      const parentId = definition.parentKey
        ? (learningPageIds.get(definition.parentKey) ?? null)
        : null;
      const existing = definition.slug
        ? await prisma.learningPage.findUnique({
            where: { slug: definition.slug },
          })
        : await prisma.learningPage.findFirst({
            where: {
              kind: definition.kind,
              title: definition.title,
              parentId,
            },
          });
      const data = {
        kind: definition.kind,
        title: definition.title,
        menuLabel: definition.menuLabel,
        slug: definition.slug,
        summary: definition.summary,
        bodyMarkdown: definition.body,
        parentId,
        sortOrder: definition.sortOrder,
        showInMenu: definition.showInMenu,
        status: definition.status,
        isHome: definition.isHome,
        publishedAt:
          definition.status === "PUBLISHED" ? addUtcDays(today, -30) : null,
        createdById: admin.id,
        updatedById: admin.id,
      };
      const page = existing
        ? await prisma.learningPage.update({
            where: { id: existing.id },
            data,
          })
        : await prisma.learningPage.create({ data });
      learningPageIds.set(definition.key, page.id);
      await prisma.learningPageRule.deleteMany({ where: { pageId: page.id } });
      const ruleRows = definition.rules.map((rule) => ({
        pageId: page.id,
        disciplineId: disciplineLookup.get(
          rule.discipline as "Karate" | "Jujitsu",
        )!.id,
        minimumBeltId: rule.minimumBelt
          ? beltLookup.get(`${rule.discipline}:${rule.minimumBelt}`)!.id
          : null,
      }));
      if (ruleRows.length > 0) {
        await prisma.learningPageRule.createMany({ data: ruleRows });
      }
      await prisma.learningPageStudentAccess.deleteMany({
        where: { pageId: page.id },
      });
    }
    const schedulePageExisting = await prisma.learningPage.findFirst({
      where: { kind: "SCHEDULE" },
    });
    const schedulePageData = {
      kind: "SCHEDULE" as const,
      title: "Class timetable",
      menuLabel: "Timetable",
      slug: null,
      summary:
        "Your weekly training timetable and upcoming classes, built from your disciplines and locations.",
      bodyMarkdown: "",
      parentId: learningPageIds.get("dojoLife")!,
      sortOrder: 20,
      showInMenu: true,
      status: "PUBLISHED" as const,
      isHome: false,
      publishedAt: addUtcDays(today, -30),
      createdById: admin.id,
      updatedById: admin.id,
    };
    if (schedulePageExisting) {
      await prisma.learningPage.update({
        where: { id: schedulePageExisting.id },
        data: schedulePageData,
      });
    } else {
      await prisma.learningPage.create({ data: schedulePageData });
    }
    const draftExisting = await prisma.learningPage.findUnique({
      where: { slug: "spring-seminar-draft" },
    });
    const draftData = {
      kind: "CONTENT" as const,
      title: "Upcoming seminar (draft)",
      menuLabel: "Seminar",
      slug: "spring-seminar-draft",
      summary:
        "Draft information for the next guest instructor seminar. Not visible to learners yet.",
      bodyMarkdown:
        "# Spring seminar - draft\n\nDetails are still being confirmed. Publish this page once the date and venue are locked in.",
      parentId: learningPageIds.get("dojoLife")!,
      sortOrder: 30,
      showInMenu: false,
      status: "DRAFT" as const,
      isHome: false,
      publishedAt: null,
      createdById: coachUser.id,
      updatedById: coachUser.id,
    };
    if (draftExisting) {
      await prisma.learningPage.update({
        where: { id: draftExisting.id },
        data: draftData,
      });
    } else {
      await prisma.learningPage.create({ data: draftData });
    }
    const advancedKataPageId = learningPageIds.get("advancedKata")!;
    await prisma.learningPageStudentAccess.createMany({
      data: [
        { pageId: advancedKataPageId, studentId: studentIds.get("noah")! },
      ],
      skipDuplicates: true,
    });

    async function ensureLearnerAccount(input: {
      email: string;
      name: string;
      studentKeys?: string[];
      householdId?: string;
    }) {
      const account = await prisma.learnerAccount.upsert({
        where: { email: input.email },
        update: {
          name: input.name,
          passwordHash: demoPasswordHash,
          disabled: false,
        },
        create: {
          email: input.email,
          name: input.name,
          passwordHash: demoPasswordHash,
        },
      });
      for (const studentKey of input.studentKeys ?? []) {
        await prisma.learnerAccountStudent.upsert({
          where: {
            accountId_studentId: {
              accountId: account.id,
              studentId: studentIds.get(studentKey)!,
            },
          },
          update: { relationship: "SELF" },
          create: {
            accountId: account.id,
            studentId: studentIds.get(studentKey)!,
            relationship: "SELF",
          },
        });
      }
      if (input.householdId) {
        await prisma.learnerAccountHousehold.upsert({
          where: {
            accountId_householdId: {
              accountId: account.id,
              householdId: input.householdId,
            },
          },
          update: {},
          create: { accountId: account.id, householdId: input.householdId },
        });
      }
      return account;
    }
    await ensureLearnerAccount({
      email: `maya.patel@${DEMO_DOMAIN}`,
      name: "Maya Patel",
      studentKeys: ["maya"],
    });
    await ensureLearnerAccount({
      email: `sarah.bennett@${DEMO_DOMAIN}`,
      name: "Sarah Bennett",
      householdId: bennettHousehold.id,
    });
    await ensureLearnerAccount({
      email: `liam.carter@${DEMO_DOMAIN}`,
      name: "Liam Carter",
      studentKeys: ["liam"],
    });

    const portalTokens = [
      {
        raw: "demo-portal-liam-2026",
        studentId: studentIds.get("liam")!,
        householdId: null as string | null,
      },
      {
        raw: "demo-portal-bennett-2026",
        studentId: null as string | null,
        householdId: bennettHousehold.id,
      },
    ];
    await prisma.portalToken.deleteMany({
      where: {
        tokenHash: { in: portalTokens.map((token) => hashToken(token.raw)) },
      },
    });
    for (const token of portalTokens) {
      await prisma.portalToken.create({
        data: {
          tokenHash: hashToken(token.raw),
          studentId: token.studentId,
          householdId: token.householdId,
          expiresAt: addUtcDays(now, 30),
        },
      });
    }

    console.log("Seeding demo email log, campaigns and audit history...");
    await prisma.notificationLog.deleteMany({
      where: { assessmentId: { startsWith: "demo:" } },
    });
    const emailLogRows = [
      {
        type: "CLASSREMINDER",
        sentTo: `liam.carter@${DEMO_DOMAIN}`,
        subject: "Class reminder: Karate Fundamentals tomorrow",
        status: "SENT",
        errorMessage: null,
        sentAt: new Date(now.getTime() - 3 * 60 * 60_000),
        assessmentId: "demo:log-1",
        sentById: null,
      },
      {
        type: "CLASSREMINDER",
        sentTo: `noah.nguyen@${DEMO_DOMAIN}`,
        subject: "Class reminder: Northside Karate tomorrow",
        status: "FAILED",
        errorMessage: "SMTP connection timed out after 10 seconds",
        sentAt: new Date(now.getTime() - 90 * 60_000),
        assessmentId: "demo:log-2",
        sentById: null,
      },
      {
        type: "PAYMENTREMINDER",
        sentTo: `ethan.brooks@${DEMO_DOMAIN}`,
        subject: "Invoice overdue: Adult Karate & Jujitsu Unlimited",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -2),
        assessmentId: "demo:log-3",
        sentById: null,
      },
      {
        type: "TRIALFOLLOWUP",
        sentTo: `mateo.garcia@${DEMO_DOMAIN}`,
        subject: "How was your first Jujitsu class?",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -1),
        assessmentId: "demo:log-4",
        sentById: null,
      },
      {
        type: "BOOKINGSTAFF",
        sentTo: `office@${DEMO_DOMAIN}`,
        subject: "New trial booking: Jordan Lee",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -3),
        assessmentId: "demo:log-5",
        sentById: admin.id,
      },
      {
        type: "BIRTHDAY",
        sentTo: `rachel.thompson@${DEMO_DOMAIN}`,
        subject: "Happy birthday from Sakura Martial Arts Academy",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -5),
        assessmentId: "demo:log-6",
        sentById: null,
      },
      {
        type: "PORTALLINK",
        sentTo: `sarah.bennett@${DEMO_DOMAIN}`,
        subject: "Your member portal link",
        status: "FAILED",
        errorMessage: "550 5.1.1 Recipient mailbox unavailable",
        sentAt: addUtcDays(now, -4),
        assessmentId: "demo:log-7",
        sentById: null,
      },
      {
        type: "CAMPAIGN",
        sentTo: `liam.carter@${DEMO_DOMAIN}`,
        subject: "Autumn grading timetable is now open",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -6),
        assessmentId: "demo:log-8",
        sentById: admin.id,
      },
      {
        type: "INVITE",
        sentTo: `maya.patel@${DEMO_DOMAIN}`,
        subject: "You're invited to the member portal",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -14),
        assessmentId: "demo:log-9",
        sentById: admin.id,
      },
      {
        type: "TEST",
        sentTo: `office@${DEMO_DOMAIN}`,
        subject: "Sakura Martial Arts Academy - SMTP test",
        status: "SENT",
        errorMessage: null,
        sentAt: addUtcDays(now, -10),
        assessmentId: "demo:log-10",
        sentById: admin.id,
      },
    ];
    await prisma.notificationLog.createMany({ data: emailLogRows });

    const campaignRecipientByEmail = new Map<
      string,
      { studentId: string; email: string }
    >();
    for (const student of demoStudents) {
      if (student.status !== "ACTIVE") continue;
      const email = (student.email ?? student.guardianEmail ?? "")
        .trim()
        .toLowerCase();
      if (!email || campaignRecipientByEmail.has(email)) continue;
      campaignRecipientByEmail.set(email, {
        studentId: studentIds.get(student.key)!,
        email,
      });
    }
    const campaignRecipients = [...campaignRecipientByEmail.values()];
    await prisma.emailCampaign.deleteMany({
      where: { subject: { startsWith: "[Demo]" } },
    });
    await prisma.emailCampaign.createMany({
      data: [
        {
          subject: "[Demo] Autumn grading timetable is now open",
          body: "Hi {{studentName}},\n\nThe grading timetable is now open on the member portal. Speak to your instructor if you have any questions.\n\n- Sakura Martial Arts Academy",
          audienceType: "ALL",
          audienceRefId: null,
          audienceLabel: "All active members",
          recipients: campaignRecipients,
          recipientCount: campaignRecipients.length,
          sentCount: campaignRecipients.length,
          failedCount: 0,
          status: "SENT",
          createdById: admin.id,
          sentAt: addUtcDays(now, -6),
        },
        {
          subject: "[Demo] Riverside Studio floor works next week",
          body: "Hi {{studentName}},\n\nRiverside Studio classes on the upcoming closed days are cancelled while the mats are refinished. Catch-up sessions are available at Main Dojo.\n\n- Sakura Martial Arts Academy",
          audienceType: "LOCATION",
          audienceRefId: riverside.id,
          audienceLabel: "Members at Riverside Studio",
          recipients: [
            {
              studentId: studentIds.get("ethan")!,
              email: `ethan.brooks@${DEMO_DOMAIN}`,
            },
          ],
          recipientCount: 1,
          sentCount: 1,
          failedCount: 0,
          status: "SENT",
          createdById: admin.id,
          sentAt: addUtcDays(now, -2),
        },
      ],
    });

    await prisma.$executeRaw`DELETE FROM audit_logs WHERE meta->>'demoSeed' = 'true'`;
    const latestPastSessionId =
      pastSessions.length > 0
        ? pastSessions[pastSessions.length - 1]!.id
        : null;
    const auditEntries: {
      userId: string;
      action: string;
      entityType: string | null;
      entityId: string | null;
      meta: Prisma.InputJsonValue;
      createdAt: Date;
    }[] = [
      {
        userId: admin.id,
        action: "LOGIN",
        entityType: "User",
        entityId: admin.id,
        meta: { demoSeed: true, note: "Signed in from the front desk" },
        createdAt: new Date(now.getTime() - 45 * 60_000),
      },
      {
        userId: admin.id,
        action: "WEBSITE_BOOKING",
        entityType: "Student",
        entityId: studentIds.get("jordan")!,
        meta: { demoSeed: true, note: "Trial booking from the public page" },
        createdAt: addUtcDays(now, -3),
      },
      {
        userId: admin.id,
        action: "CREATE_STUDENT",
        entityType: "Student",
        entityId: studentIds.get("ava")!,
        meta: { demoSeed: true, name: "Ava Thompson" },
        createdAt: addUtcDays(now, -12),
      },
      {
        userId: coachUser.id,
        action: "UPDATE_ATTENDANCE",
        entityType: "ClassSession",
        entityId: latestPastSessionId,
        meta: { demoSeed: true, entries: 6 },
        createdAt: addUtcDays(now, -1),
      },
      {
        userId: frontDeskUser.id,
        action: "RECORD_PAYMENT",
        entityType: "Invoice",
        entityId: null,
        meta: { demoSeed: true, amountCents: 18000, method: "CARD_TERMINAL" },
        createdAt: addUtcDays(now, -2),
      },
      {
        userId: admin.id,
        action: "GENERATE_INVOICES",
        entityType: "Enrollment",
        entityId: null,
        meta: { demoSeed: true, generated: 4, skipped: 1 },
        createdAt: addUtcDays(now, -4),
      },
      {
        userId: admin.id,
        action: "UPDATE_TRIAL_STAGE",
        entityType: "Student",
        entityId: studentIds.get("daniel")!,
        meta: { demoSeed: true, from: "FIRST_CLASS", to: "CONVERTED" },
        createdAt: addUtcDays(now, -2),
      },
      {
        userId: admin.id,
        action: "CREATE_INCIDENT",
        entityType: "Incident",
        entityId: incidentIdByTitle.get(incidentTitles[2]!) ?? null,
        meta: { demoSeed: true },
        createdAt: addUtcDays(now, -5),
      },
      {
        userId: admin.id,
        action: "CLOSE_INCIDENT",
        entityType: "Incident",
        entityId: incidentIdByTitle.get(incidentTitles[1]!) ?? null,
        meta: { demoSeed: true, status: "CLOSED", hasClosingNote: true },
        createdAt: addUtcDays(now, -18),
      },
      {
        userId: admin.id,
        action: "CREATE_GRADING_EVENT",
        entityType: "GradingEvent",
        entityId: null,
        meta: { demoSeed: true, name: "[Demo] Upcoming Karate grading" },
        createdAt: addUtcDays(now, -7),
      },
      {
        userId: coachUser.id,
        action: "RECORD_PROMOTION",
        entityType: "Student",
        entityId: studentIds.get("liam")!,
        meta: { demoSeed: true, belt: "Green" },
        createdAt: addUtcDays(now, -75),
      },
      {
        userId: admin.id,
        action: "RECORD_VERIFICATION",
        entityType: "Trainer",
        entityId: marcus.id,
        meta: { demoSeed: true, type: firstAidType.name },
        createdAt: addUtcDays(now, -8),
      },
      {
        userId: admin.id,
        action: "RECORD_AGREEMENT",
        entityType: "Student",
        entityId: studentIds.get("oliver")!,
        meta: { demoSeed: true, document: consentDocument.title },
        createdAt: addUtcDays(now, -25),
      },
      {
        userId: admin.id,
        action: "CREATE_CAMPAIGN",
        entityType: "EmailCampaign",
        entityId: null,
        meta: { demoSeed: true, recipients: campaignRecipients.length },
        createdAt: addUtcDays(now, -6),
      },
      {
        userId: admin.id,
        action: "UPDATE_SETTINGS",
        entityType: "Setting",
        entityId: "general",
        meta: { demoSeed: true, school: "Sakura Martial Arts Academy" },
        createdAt: addUtcDays(now, -15),
      },
      {
        userId: admin.id,
        action: "CREATE_TRAINER",
        entityType: "Trainer",
        entityId: hana.id,
        meta: { demoSeed: true, name: "Hana Sato" },
        createdAt: addUtcDays(now, -20),
      },
    ];
    await prisma.auditLog.createMany({ data: auditEntries });

    console.log("\nDemo seed complete.");
    console.log("Staff login:   http://localhost:3000/login");
    console.log(`  admin@demo.mitch-dojo.test / ${DEMO_PASSWORD} (Admin)`);
    console.log(`  coach@demo.mitch-dojo.test / ${DEMO_PASSWORD} (Trainer)`);
    console.log(
      `  frontdesk@demo.mitch-dojo.test / ${DEMO_PASSWORD} (Front Desk (Demo))`,
    );
    console.log(`  viewer@demo.mitch-dojo.test / ${DEMO_PASSWORD} (Viewer)`);
    console.log("Learner login: http://localhost:3000/learn/login");
    console.log(`  maya.patel@${DEMO_DOMAIN} / ${DEMO_PASSWORD}`);
    console.log(`  sarah.bennett@${DEMO_DOMAIN} / ${DEMO_PASSWORD}`);
    console.log(`  liam.carter@${DEMO_DOMAIN} / ${DEMO_PASSWORD}`);
    console.log("Public surfaces:");
    console.log("  Booking:  http://localhost:3000/book");
    console.log(
      "  Check-in: http://localhost:3000/checkin/demo-checkin-main-dojo?kiosk=1",
    );
    console.log(
      "  Portal:   http://localhost:3000/portal/welcome?token=demo-portal-liam-2026",
    );
    console.log(
      "  Portal (household): http://localhost:3000/portal/welcome?token=demo-portal-bennett-2026",
    );
    console.log(
      `Seeded ${demoStudentIds.length} students, ${sessions.length} sessions, ${attendanceRows.length} attendance rows, ${invoiceNumber - DEMO_INVOICE_MIN} invoices.`,
    );
  } finally {
    await prisma.$disconnect();
    await pgliteClient?.close();
  }
}

run().catch((error) => {
  console.error("Demo seed failed:", error);
  process.exit(1);
});
