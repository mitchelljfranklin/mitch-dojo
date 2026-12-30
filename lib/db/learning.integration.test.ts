import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { createStudent, deleteStudent } from "@/lib/db/students";
import {
  getHomeLearningPage,
  getLearnerRankSummaries,
  getLearningMenu,
  listLearningGrantStudents,
  getLearningPageAccess,
  getLearningPageBySlug,
  getLearningPageNeighbors,
  getLearningPreviewRoster,
  getPublishedLearningPageByKind,
  listAdminLearningPages,
  listUnlockedLearningPages,
} from "@/lib/db/learning";

const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);
const suffix = Date.now().toString(36);

let locationId: string;
let karateId: string;
let jujitsuId: string;
let whiteBeltId: string;
let yellowBeltId: string;
let redBeltId: string;
let studentId: string;
let homePageId: string;
let homeChildPageId: string;
let redPageId: string;
let jujitsuPageId: string;
let whitePageId: string;
let groupPageId: string;
let schedulePageId: string;
let emptyGroupId: string;

beforeAll(async () => {
  if (!hasTestDatabase) return;
  const location = await createLocation({
    name: `Learning Content Dojo ${suffix}`,
    address: null,
    phone: null,
    email: null,
    isActive: true,
    sortOrder: 95,
  });
  locationId = location.id;

  const karate = await createDiscipline(`Learning Karate ${suffix}`);
  karateId = karate.id;
  const jujitsu = await createDiscipline(`Learning Jujitsu ${suffix}`);
  jujitsuId = jujitsu.id;

  const [white, yellow, red] = await Promise.all([
    prisma.beltRangeEntry.create({
      data: {
        disciplineId: karateId,
        name: "White",
        colorHex: "#fff",
        order: 0,
      },
    }),
    prisma.beltRangeEntry.create({
      data: {
        disciplineId: karateId,
        name: "Yellow",
        colorHex: "#facc15",
        order: 1,
      },
    }),
    prisma.beltRangeEntry.create({
      data: {
        disciplineId: karateId,
        name: "Red",
        colorHex: "#dc2626",
        order: 2,
      },
    }),
  ]);
  whiteBeltId = white.id;
  yellowBeltId = yellow.id;
  redBeltId = red.id;
  await prisma.beltRangeEntry.create({
    data: {
      disciplineId: jujitsuId,
      name: "White",
      colorHex: "#fff",
      order: 0,
    },
  });

  studentId = await createStudent({
    firstName: "Learning",
    lastName: `Kid${suffix}`,
    email: null,
    phone: null,
    dateOfBirth: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    guardianName: null,
    guardianEmail: null,
    guardianPhone: null,
    guardianRelationship: null,
    medicalMedications: null,
    medicalConditions: null,
    medicalInjuries: null,
    addressLine: null,
    city: null,
    state: null,
    postcode: null,
    country: null,
    notes: null,
    status: "ACTIVE",
    locationIds: [locationId],
    primaryLocationId: locationId,
    disciplineIds: [karateId],
  });
  await prisma.studentBelt.create({
    data: {
      studentId,
      beltRangeEntryId: yellowBeltId,
      beltName: "Yellow",
      colorHex: "#facc15",
      awardedAt: new Date(),
    },
  });

  const home = await prisma.learningPage.create({
    data: {
      kind: "CONTENT",
      title: `Welcome ${suffix}`,
      slug: `welcome-${suffix}`,
      bodyMarkdown: "# Welcome",
      status: "PUBLISHED",
      isHome: true,
      publishedAt: new Date(),
    },
  });
  homePageId = home.id;
  const homeChild = await prisma.learningPage.create({
    data: {
      kind: "CONTENT",
      title: `Home Child ${suffix}`,
      slug: `home-child-${suffix}`,
      bodyMarkdown: "Child of the home page",
      parentId: home.id,
      status: "PUBLISHED",
      sortOrder: 0,
      publishedAt: new Date(),
    },
  });
  homeChildPageId = homeChild.id;
  const group = await prisma.learningPage.create({
    data: {
      kind: "GROUP",
      title: `Your Journey ${suffix}`,
      status: "PUBLISHED",
      sortOrder: 1,
      publishedAt: new Date(),
    },
  });
  groupPageId = group.id;
  const whitePage = await prisma.learningPage.create({
    data: {
      kind: "CONTENT",
      title: "White Belt",
      slug: `white-${suffix}`,
      bodyMarkdown: "White belt body",
      parentId: group.id,
      status: "PUBLISHED",
      sortOrder: 1,
      publishedAt: new Date(),
      rules: {
        create: {
          disciplineId: karateId,
          minimumBeltId: whiteBeltId,
        },
      },
    },
  });
  whitePageId = whitePage.id;
  const redPage = await prisma.learningPage.create({
    data: {
      kind: "CONTENT",
      title: "Red Belt",
      slug: `red-${suffix}`,
      bodyMarkdown: "Red belt body",
      parentId: group.id,
      status: "PUBLISHED",
      sortOrder: 2,
      publishedAt: new Date(),
      rules: {
        create: {
          disciplineId: karateId,
          minimumBeltId: redBeltId,
        },
      },
    },
  });
  redPageId = redPage.id;
  const jujitsuPage = await prisma.learningPage.create({
    data: {
      kind: "CONTENT",
      title: "Jujitsu Basics",
      slug: `jujitsu-${suffix}`,
      bodyMarkdown: "Jujitsu body",
      parentId: group.id,
      status: "PUBLISHED",
      sortOrder: 3,
      publishedAt: new Date(),
      rules: {
        create: {
          disciplineId: jujitsuId,
          minimumBeltId: null,
        },
      },
    },
  });
  jujitsuPageId = jujitsuPage.id;

  const schedule = await prisma.learningPage.create({
    data: {
      kind: "SCHEDULE",
      title: `Schedule ${suffix}`,
      summary: "Your classes.",
      status: "PUBLISHED",
      sortOrder: 4,
      publishedAt: new Date(),
    },
  });
  schedulePageId = schedule.id;

  const emptyGroup = await prisma.learningPage.create({
    data: {
      kind: "GROUP",
      title: `Empty Group ${suffix}`,
      status: "PUBLISHED",
      sortOrder: 5,
      publishedAt: new Date(),
    },
  });
  emptyGroupId = emptyGroup.id;
});

afterAll(async () => {
  if (!hasTestDatabase) return;
  const parents = await prisma.learningPage.findMany({
    where: { title: { contains: suffix } },
    select: { id: true },
  });
  await prisma.learningPage
    .deleteMany({
      where: { parentId: { in: parents.map((page) => page.id) } },
    })
    .catch(() => undefined);
  await prisma.learningPage
    .deleteMany({ where: { title: { contains: suffix } } })
    .catch(() => undefined);
  await prisma.studentBelt
    .deleteMany({ where: { studentId } })
    .catch(() => undefined);
  if (studentId) await deleteStudent(studentId).catch(() => undefined);
  await deleteDiscipline(karateId).catch(() => undefined);
  await deleteDiscipline(jujitsuId).catch(() => undefined);
  await deleteLocation(locationId).catch(() => undefined);
  await prisma.$disconnect();
});

describe.skipIf(!hasTestDatabase)("learning content access", () => {
  it("builds the menu with visible and locked pages, hiding other disciplines", async () => {
    const menu = await getLearningMenu(studentId);
    const group = menu.find((node) => node.id === groupPageId);
    expect(group).toBeDefined();
    expect(group?.state).toBe("VISIBLE");
    expect(group?.children.map((child) => child.title)).toEqual([
      "White Belt",
      "Red Belt",
    ]);

    const red = group?.children.find((child) => child.title === "Red Belt");
    expect(red?.state).toBe("LOCKED");
    expect(red?.required).toEqual({
      disciplineName: `Learning Karate ${suffix}`,
      beltName: "Red",
    });
    expect(group?.children.some((child) => child.id === jujitsuPageId)).toBe(
      false,
    );
    // Published groups with no visible children are pruned from the menu.
    expect(menu.some((node) => node.id === emptyGroupId)).toBe(false);
    // The home page is reached via the fixed Home link, not the tree, but its
    // children still need a menu entry.
    expect(menu.some((node) => node.id === homePageId)).toBe(false);
    expect(menu.find((node) => node.id === homeChildPageId)?.state).toBe(
      "VISIBLE",
    );
  });

  it("lets an explicit student grant override the rank rules", async () => {
    await prisma.learningPageStudentAccess.create({
      data: { pageId: redPageId, studentId },
    });

    try {
      const red = await getLearningPageBySlug(studentId, `red-${suffix}`);
      expect(red?.access.state).toBe("VISIBLE");

      const menu = await getLearningMenu(studentId);
      const group = menu.find((node) => node.id === groupPageId);
      expect(group?.children.some((child) => child.id === redPageId)).toBe(
        true,
      );
    } finally {
      await prisma.learningPageStudentAccess.deleteMany({
        where: { pageId: redPageId, studentId },
      });
    }
  });

  it("returns the page access state and home page", async () => {
    const red = await getLearningPageBySlug(studentId, `red-${suffix}`);
    expect(red?.access.state).toBe("LOCKED");
    const jujitsu = await getLearningPageBySlug(studentId, `jujitsu-${suffix}`);
    expect(jujitsu?.access.state).toBe("HIDDEN");
    const white = await getLearningPageBySlug(studentId, `white-${suffix}`);
    expect(white?.access.state).toBe("VISIBLE");
    expect(await getLearningPageAccess(studentId, jujitsuPageId)).toEqual({
      state: "HIDDEN",
      required: null,
    });

    const home = await getHomeLearningPage(studentId);
    expect(home?.id).toBe(homePageId);
    expect(home?.access.state).toBe("VISIBLE");
  });

  it("lists grant students with discipline context and gates email on permission", async () => {
    const email = `grant-picker-${suffix}@example.test`;
    const extra = await prisma.student.create({
      data: {
        firstName: "Grant",
        lastName: `Picker${suffix}`,
        email,
        status: "ACTIVE",
        disciplines: { create: { disciplineId: karateId } },
      },
      select: { id: true },
    });
    try {
      const restricted = await listLearningGrantStudents();
      const restrictedRow = restricted.find((row) => row.id === extra.id);
      expect(restrictedRow).toEqual({
        id: extra.id,
        firstName: "Grant",
        lastName: `Picker${suffix}`,
        email: null,
        status: "ACTIVE",
        disciplines: [`Learning Karate ${suffix}`],
      });

      const withEmail = await listLearningGrantStudents({ includeEmail: true });
      expect(withEmail.find((row) => row.id === extra.id)?.email).toBe(email);
    } finally {
      await prisma.student
        .delete({ where: { id: extra.id } })
        .catch(() => undefined);
    }
  });

  it("includes existing inactive and alumni grants in the picker only when requested", async () => {
    const email = `grant-picker-inactive-${suffix}@example.test`;
    const inactive = await prisma.student.create({
      data: {
        firstName: "Inactive",
        lastName: `Grant${suffix}`,
        email,
        status: "ALUMNI",
      },
      select: { id: true },
    });
    try {
      const defaultList = await listLearningGrantStudents();
      expect(defaultList.some((row) => row.id === inactive.id)).toBe(false);

      const included = await listLearningGrantStudents({
        includeEmail: true,
        includeStudentIds: [inactive.id],
      });
      expect(included.find((row) => row.id === inactive.id)).toEqual({
        id: inactive.id,
        firstName: "Inactive",
        lastName: `Grant${suffix}`,
        email,
        status: "ALUMNI",
        disciplines: [],
      });
    } finally {
      await prisma.student
        .delete({ where: { id: inactive.id } })
        .catch(() => undefined);
    }
  });

  it("computes access and ranks for the whole preview roster from batched data", async () => {
    const roster = await getLearningPreviewRoster(redPageId);
    const previewStudent = roster.students.find(
      (student) => student.id === studentId,
    );
    expect(previewStudent).toBeDefined();
    expect(
      previewStudent?.ranks.find((rank) =>
        rank.disciplineName.includes(`Learning Karate ${suffix}`),
      )?.beltName,
    ).toBe("Yellow");
    expect(roster.accessByStudentId.get(studentId)).toEqual(
      await getLearningPageAccess(studentId, redPageId),
    );
    expect(roster.accessByStudentId.get(studentId)?.state).toBe("LOCKED");
  });

  it("returns the published schedule page by kind and excludes drafts", async () => {
    const schedule = await getPublishedLearningPageByKind(
      studentId,
      "SCHEDULE",
    );
    expect(schedule?.id).toBe(schedulePageId);
    expect(schedule?.slug).toBeNull();
    expect(schedule?.access.state).toBe("VISIBLE");

    const menu = await getLearningMenu(studentId);
    const node = menu.find((entry) => entry.id === schedulePageId);
    expect(node?.kind).toBe("SCHEDULE");
    expect(node?.slug).toBeNull();

    await prisma.learningPage.update({
      where: { id: schedulePageId },
      data: { status: "DRAFT" },
    });
    try {
      expect(
        await getPublishedLearningPageByKind(studentId, "SCHEDULE"),
      ).toBeNull();
    } finally {
      await prisma.learningPage.update({
        where: { id: schedulePageId },
        data: { status: "PUBLISHED" },
      });
    }
  });

  it("does not treat a historical belt row as enrollment in that discipline", async () => {
    const jujitsuWhite = await prisma.beltRangeEntry.findFirstOrThrow({
      where: { disciplineId: jujitsuId, name: "White" },
      select: { id: true },
    });
    const historicalBelt = await prisma.studentBelt.create({
      data: {
        studentId,
        beltRangeEntryId: jujitsuWhite.id,
        beltName: "White",
        colorHex: "#fff",
        awardedAt: new Date("2025-01-01"),
      },
      select: { id: true },
    });
    try {
      const jujitsu = await getLearningPageBySlug(
        studentId,
        `jujitsu-${suffix}`,
      );
      expect(jujitsu?.access.state).toBe("HIDDEN");
      expect(await getLearningPageAccess(studentId, jujitsuPageId)).toEqual({
        state: "HIDDEN",
        required: null,
      });
    } finally {
      await prisma.studentBelt
        .delete({ where: { id: historicalBelt.id } })
        .catch(() => undefined);
    }
  });

  it("lists pages for the admin tree with rule counts", async () => {
    const pages = await listAdminLearningPages();
    const red = pages.find((page) => page.id === redPageId);
    expect(red?.rules).toHaveLength(1);
    expect(red?.rules[0]?.minimumBeltName).toBe("Red");
    expect(red?.status).toBe("PUBLISHED");
    expect(whitePageId).toBeTruthy();
  });

  it("orders neighbours by the rendered menu and lists unlocked pages, ranks", async () => {
    const ranks = await getLearnerRankSummaries(studentId);
    expect(ranks).toEqual([
      {
        disciplineId: karateId,
        disciplineName: `Learning Karate ${suffix}`,
        beltName: "Yellow",
      },
    ]);

    // Menu order: home child (promoted to root) then White Belt inside the group.
    const unlocked = await listUnlockedLearningPages(studentId);
    expect(unlocked.map((page) => page.id)).toEqual([
      homeChildPageId,
      whitePageId,
    ]);
    expect(
      (await listUnlockedLearningPages(studentId, 1)).map((p) => p.id),
    ).toEqual([homeChildPageId]);

    const homeChildNeighbors = await getLearningPageNeighbors(
      studentId,
      homeChildPageId,
    );
    expect(homeChildNeighbors.previous).toBeNull();
    expect(homeChildNeighbors.next?.id).toBe(whitePageId);

    const whiteNeighbors = await getLearningPageNeighbors(
      studentId,
      whitePageId,
    );
    expect(whiteNeighbors.previous?.id).toBe(homeChildPageId);
    expect(whiteNeighbors.next).toBeNull();

    // Unlisted pages (showInMenu=false) are excluded from menu order.
    const unlisted = await prisma.learningPage.create({
      data: {
        kind: "CONTENT",
        title: `Unlisted ${suffix}`,
        slug: `unlisted-${suffix}`,
        bodyMarkdown: "Hidden from menu",
        status: "PUBLISHED",
        showInMenu: false,
        sortOrder: 0,
        publishedAt: new Date(),
      },
    });
    try {
      expect(
        (await listUnlockedLearningPages(studentId)).map((p) => p.id),
      ).not.toContain(unlisted.id);
      const neighbors = await getLearningPageNeighbors(studentId, whitePageId);
      expect(neighbors.next).toBeNull();
    } finally {
      await prisma.learningPage
        .delete({ where: { id: unlisted.id } })
        .catch(() => undefined);
    }
  });
});
