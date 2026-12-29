import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { createLocation, deleteLocation } from "@/lib/db/locations";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createLearnerAccount, setLearnerPassword } from "@/lib/db/learners";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);
const learnerEmail = `e2e-schedule-${suffix}@example.test`;
const password = "schedule-password-1234";
const courseName = `Schedule E2E Course ${suffix}`;
const scheduleTitle = `Schedule ${suffix}`;

let locationId: string;
let disciplineId: string;
let courseId: string;
let studentId: string;
let accountId: string;
let schedulePageId: string;

function utcDayOffset(offset: number): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

test.describe("learning schedule", () => {
  test.beforeAll(async () => {
    const location = await createLocation({
      name: `Schedule E2E Dojo ${suffix}`,
      address: null,
      phone: null,
      email: null,
      isActive: true,
      sortOrder: 80,
    });
    locationId = location.id;

    const discipline = await createDiscipline(`ScheduleSpec Karate ${suffix}`);
    disciplineId = discipline.id;

    const course = await prisma.course.create({
      data: {
        name: courseName,
        locationId,
        disciplineId,
        trainingTimes: {
          create: [{ weekday: 2, startTime: "06:30", endTime: "07:30" }],
        },
      },
    });
    courseId = course.id;

    await prisma.classSession.createMany({
      data: [
        {
          courseId,
          locationId,
          date: utcDayOffset(1),
          startTime: "06:30",
          endTime: "07:30",
        },
        {
          courseId,
          locationId,
          date: utcDayOffset(2),
          startTime: "06:30",
          endTime: "07:30",
        },
      ],
    });

    studentId = await createStudent({
      firstName: "Schedule",
      lastName: `Kid${suffix}`,
      email: learnerEmail,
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
      disciplineIds: [disciplineId],
    });

    const account = await createLearnerAccount({
      email: learnerEmail,
      name: "Schedule Kid",
      password,
    });
    accountId = account.id;
    await setLearnerPassword(account.id, password);
    await prisma.learnerAccountStudent.create({
      data: { accountId: account.id, studentId, relationship: "SELF" },
    });

    // No other spec uses SCHEDULE pages; clearing leftovers keeps the single
    // system page deterministic across retries and crashed runs.
    await prisma.learningPage.deleteMany({ where: { kind: "SCHEDULE" } });
    const schedulePage = await prisma.learningPage.create({
      data: {
        kind: "SCHEDULE",
        title: scheduleTitle,
        summary: "Your weekly classes.",
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });
    schedulePageId = schedulePage.id;
  });

  test.afterAll(async () => {
    await prisma.learningPage
      .deleteMany({ where: { title: { contains: suffix } } })
      .catch(() => undefined);
    if (studentId) await deleteStudent(studentId).catch(() => undefined);
    await prisma.learnerAccount
      .deleteMany({ where: { id: accountId } })
      .catch(() => undefined);
    await prisma.classSession
      .deleteMany({ where: { courseId } })
      .catch(() => undefined);
    await prisma.course
      .deleteMany({ where: { id: courseId } })
      .catch(() => undefined);
    if (disciplineId)
      await deleteDiscipline(disciplineId).catch(() => undefined);
    if (locationId) await deleteLocation(locationId).catch(() => undefined);
  });

  test("staff can choose the schedule kind and cannot add a second one", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/learning");
    const scheduleOption = page.locator(
      '#new-page-kind option[value="SCHEDULE"]',
    );
    await expect(scheduleOption).toBeDisabled();
    await expect(
      page.getByText(/A schedule page already exists/),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/learning$/);

    await page.getByRole("link", { name: scheduleTitle, exact: true }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
    await expect(
      page.locator('#page-kind option[value="SCHEDULE"]'),
    ).toBeEnabled();

    const otherPage = await prisma.learningPage.create({
      data: {
        kind: "CONTENT",
        title: `Schedule Editor Other ${suffix}`,
        slug: `schedule-editor-other-${suffix}`,
        status: "DRAFT",
      },
      select: { id: true },
    });
    try {
      await page.goto(`/admin/learning/${otherPage.id}`);
      await expect(
        page.locator('#page-kind option[value="SCHEDULE"]'),
      ).toBeDisabled();
      await expect(
        page.getByText(/A schedule page already exists/),
      ).toBeVisible();
    } finally {
      await prisma.learningPage
        .delete({ where: { id: otherPage.id } })
        .catch(() => undefined);
    }
    await page.goto(`/admin/learning/${schedulePageId}`);
    await page.getByRole("link", { name: "Preview" }).click();
    await page.waitForURL(/\/admin\/learning\/preview\//);
    await page
      .getByLabel("Preview as")
      .selectOption({ label: `Schedule Kid${suffix}` });
    await page.getByRole("button", { name: "Update preview" }).click();
    await expect(
      page.getByRole("heading", { name: "Weekly timetable" }),
    ).toBeVisible();
    await expect(page.getByText(courseName).first()).toBeVisible();
    // The learner calendar endpoint needs a learner session, so staff preview
    // must not offer a download that would 404.
    await expect(
      page.getByRole("link", { name: "Download calendar" }),
    ).toHaveCount(0);
  });

  test("a learner sees the derived timetable and can download the calendar", async ({
    page,
  }) => {
    await page.goto("/learn/login?next=/learn");
    await page.locator("#learner-email").fill(learnerEmail);
    await page.locator("#learner-password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => url.pathname === "/learn");

    await page.getByRole("link", { name: scheduleTitle }).click();
    await page.waitForURL("**/learn/schedule");

    await expect(
      page.getByRole("heading", { name: "Weekly timetable" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Upcoming classes" }),
    ).toBeVisible();
    await expect(page.getByText(courseName).first()).toBeVisible();
    await expect(page.getByText(/06:30/).first()).toBeVisible();
    await expect(
      page.getByText(`Schedule E2E Dojo ${suffix}`).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download calendar" }),
    ).toBeVisible();
    const download = page.getByRole("link", { name: "Download calendar" });
    const href = await download.getAttribute("href");
    expect(href).toContain(`child=${studentId}`);
    const calendar = await page.request.get(href!);
    expect(calendar.status()).toBe(200);
    expect(calendar.headers()["content-type"]).toContain("text/calendar");
    expect(await calendar.text()).toContain(courseName);

    const unknownChild = await page.request.get(
      "/api/learn/calendar?child=not-a-real-student",
    );
    expect(unknownChild.status()).toBe(404);
  });

  test("the schedule page honours rank rules and publishing", async ({
    page,
  }) => {
    await prisma.learningPageRule.deleteMany({
      where: { pageId: schedulePageId },
    });
    await prisma.beltRangeEntry.deleteMany({
      where: { disciplineId, name: "Schedule Red" },
    });
    const belt = await prisma.beltRangeEntry.create({
      data: {
        disciplineId,
        name: "Schedule Red",
        colorHex: "#dc2626",
        order: 0,
      },
    });
    await prisma.learningPageRule.create({
      data: {
        pageId: schedulePageId,
        disciplineId,
        minimumBeltId: belt.id,
      },
    });

    await page.goto("/learn/login?next=/learn");
    await page.locator("#learner-email").fill(learnerEmail);
    await page.locator("#learner-password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => url.pathname === "/learn");

    await expect(page.getByText(scheduleTitle)).toBeVisible();
    await expect(page.getByRole("link", { name: scheduleTitle })).toHaveCount(
      0,
    );

    await page.goto("/learn/schedule");
    await expect(page.getByText(/unlocks at Schedule Red/)).toBeVisible();
    await expect(page.getByText(courseName)).toHaveCount(0);

    const calendar = await page.request.get("/api/learn/calendar");
    expect(calendar.status()).toBe(404);

    await prisma.learningPage.update({
      where: { id: schedulePageId },
      data: { status: "DRAFT" },
    });
    const hidden = await page.goto("/learn/schedule");
    expect(hidden?.status()).toBe(404);
  });
});
