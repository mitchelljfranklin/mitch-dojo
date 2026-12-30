import { expect, test } from "@playwright/test";

import { prisma } from "@/lib/prisma";
import { createDiscipline, deleteDiscipline } from "@/lib/db/belts";
import { createStudent, deleteStudent } from "@/lib/db/students";
import { createLearnerAccount, setLearnerPassword } from "@/lib/db/learners";
import { getStorage } from "@/lib/storage";
import { E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from "./global-setup";

const suffix = Date.now().toString(36);
const learnerEmail = `e2e-content-${suffix}@example.test`;
const password = "content-password-1234";

let karateId: string;
let jujitsuId: string;
let studentId: string;
let accountId: string;
let redBeltId: string;
let whitePageId: string;
let redPageId: string;
let whiteAssetUrl: string;
let redAssetUrl: string;

test.describe("learning content", () => {
  test.beforeAll(async () => {
    const karate = await createDiscipline(`Content Karate ${suffix}`);
    karateId = karate.id;
    const jujitsu = await createDiscipline(`Content Jujitsu ${suffix}`);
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
    await prisma.beltRangeEntry.create({
      data: {
        disciplineId: jujitsuId,
        name: "White",
        colorHex: "#fff",
        order: 0,
      },
    });
    redBeltId = red.id;

    studentId = await createStudent({
      firstName: "Content",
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
      locationIds: [],
      primaryLocationId: "",
      disciplineIds: [karateId],
    });
    await prisma.studentBelt.create({
      data: {
        studentId,
        beltRangeEntryId: yellow.id,
        beltName: "Yellow",
        colorHex: "#facc15",
        awardedAt: new Date(),
      },
    });

    const account = await createLearnerAccount({
      email: learnerEmail,
      name: "Content Kid",
      password,
    });
    accountId = account.id;
    await setLearnerPassword(account.id, password);
    await prisma.learnerAccountStudent.create({
      data: { accountId: account.id, studentId, relationship: "SELF" },
    });

    await prisma.learningPage.create({
      data: {
        kind: "CONTENT",
        title: `Welcome ${suffix}`,
        slug: `welcome-${suffix}`,
        bodyMarkdown: "# Welcome to the dojo",
        status: "PUBLISHED",
        isHome: true,
        publishedAt: new Date(),
      },
    });

    const group = await prisma.learningPage.create({
      data: {
        kind: "GROUP",
        title: `Your Journey ${suffix}`,
        status: "PUBLISHED",
        sortOrder: 1,
        publishedAt: new Date(),
      },
    });

    const whitePage = await prisma.learningPage.create({
      data: {
        kind: "CONTENT",
        title: "White Belt",
        slug: `white-${suffix}`,
        bodyMarkdown: "White belt body with ==focus==.",
        parentId: group.id,
        status: "PUBLISHED",
        sortOrder: 1,
        publishedAt: new Date(),
        rules: { create: { disciplineId: karateId, minimumBeltId: white.id } },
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
        rules: { create: { disciplineId: karateId, minimumBeltId: red.id } },
      },
    });
    redPageId = redPage.id;

    // Page-scoped assets used by the access e2e below.
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    const storage = await getStorage();
    const assetForPage = async (pageId: string): Promise<string> => {
      const storageKey = `learning/${pageId}/e2e-${suffix}.png`;
      await storage.save(storageKey, png);
      const asset = await prisma.learningAsset.create({
        data: {
          pageId,
          storageKey,
          fileName: "dot.png",
          mimeType: "image/png",
          sizeBytes: png.length,
        },
      });
      return `/api/learning/assets/${asset.id}`;
    };
    whiteAssetUrl = await assetForPage(whitePageId);
    redAssetUrl = await assetForPage(redPageId);

    await prisma.learningPage.create({
      data: {
        kind: "CONTENT",
        title: "Jujitsu Basics",
        slug: `jujitsu-${suffix}`,
        bodyMarkdown: "Jujitsu body",
        parentId: group.id,
        status: "PUBLISHED",
        sortOrder: 3,
        publishedAt: new Date(),
        rules: { create: { disciplineId: jujitsuId, minimumBeltId: null } },
      },
    });
  });

  test.afterAll(async () => {
    const assets = await prisma.learningAsset.findMany({
      where: { page: { title: { contains: suffix } } },
      select: { storageKey: true },
    });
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
    const storage = await getStorage();
    for (const asset of assets) {
      await storage.delete(asset.storageKey).catch(() => undefined);
    }
    await prisma.studentBelt
      .deleteMany({ where: { studentId } })
      .catch(() => undefined);
    if (studentId) await deleteStudent(studentId).catch(() => undefined);
    await prisma.learnerAccount
      .deleteMany({ where: { id: accountId } })
      .catch(() => undefined);
    await deleteDiscipline(karateId).catch(() => undefined);
    await deleteDiscipline(jujitsuId).catch(() => undefined);
  });

  test("learner menu hides, locks and reveals pages by rank", async ({
    page,
    request,
    context,
  }) => {
    const anonymousAsset = await request.get(whiteAssetUrl);
    expect(anonymousAsset.status()).toBe(404);

    await page.goto("/learn/login?next=/learn");
    await page.locator("#learner-email").fill(learnerEmail);
    await page.locator("#learner-password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => url.pathname === "/learn");

    // Page-scoped images follow the same access rules as the page.
    const visibleAsset = await page.goto(whiteAssetUrl);
    expect(visibleAsset?.status()).toBe(200);
    expect(visibleAsset?.headers()["content-type"]).toContain("image/png");
    const lockedAsset = await page.goto(redAssetUrl);
    expect(lockedAsset?.status()).toBe(404);

    await page.goto("/learn");
    await page.getByText(`Your Journey ${suffix}`).click();
    await expect(page.getByRole("link", { name: "White Belt" })).toBeVisible();
    await expect(page.getByText("Red Belt")).toBeVisible();
    await expect(page.getByRole("link", { name: "Red Belt" })).toHaveCount(0);
    await expect(page.getByText("Jujitsu Basics")).toHaveCount(0);

    await page.getByRole("link", { name: "White Belt" }).click();
    await page.waitForURL(`**/learn/white-${suffix}`);
    await expect(
      page.getByRole("heading", { name: "White Belt" }),
    ).toBeVisible();
    await expect(page.getByText("White belt body")).toBeVisible();
    await expect(page.locator("mark")).toContainText("focus");

    await page.goto(`/learn/red-${suffix}`);
    await expect(page.getByText(/unlocks at Red/)).toBeVisible();
    await expect(page.getByText("Red belt body")).toHaveCount(0);

    const hiddenResponse = await page.goto(`/learn/jujitsu-${suffix}`);
    expect(hiddenResponse?.status()).toBe(404);
    expect(await page.title()).not.toContain("Jujitsu Basics");

    await prisma.studentBelt.create({
      data: {
        studentId,
        beltRangeEntryId: redBeltId,
        beltName: "Red",
        colorHex: "#dc2626",
        awardedAt: new Date(Date.now() + 1000),
      },
    });
    await page.goto(`/learn/red-${suffix}`);
    await expect(page.getByRole("heading", { name: "Red Belt" })).toBeVisible();
    await expect(page.getByText("Red belt body")).toBeVisible();

    await page.goto("/learn");
    await page.getByText(`Your Journey ${suffix}`).click();
    await expect(page.getByRole("link", { name: "Red Belt" })).toBeVisible();

    // Viewing a lesson records it per active child, so Continue resumes there.
    const whitePage = await prisma.learningPage.findUnique({
      where: { slug: `white-${suffix}` },
      select: { id: true },
    });
    await page.goto(`/learn/white-${suffix}`);
    await expect
      .poll(async () => {
        const cookies = await context.cookies();
        const raw = cookies.find(
          (cookie) => cookie.name === "learning_last_page",
        )?.value;
        return raw ? decodeURIComponent(raw) : "";
      })
      .toContain(whitePage!.id);
    await page.goto("/learn");
    await expect(page.getByRole("link", { name: "Open page" })).toHaveAttribute(
      "href",
      `/learn/white-${suffix}`,
    );

    // Search covers only accessible content pages.
    await page.goto("/learn/search");
    const main = page.locator("#main-content");
    await main.getByLabel("Search learning pages").fill("White");
    await main.getByRole("button", { name: "Search" }).click();
    await expect(
      main.getByRole("link", { name: "White Belt", exact: true }),
    ).toBeVisible();
    await main.getByLabel("Search learning pages").fill("Jujitsu");
    await main.getByRole("button", { name: "Search" }).click();
    await expect(main.getByText("No lessons found")).toBeVisible();

    const robots = await page.request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain("Disallow: /learn");
  });

  test("staff can create, save and publish a page", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/learning");
    await expect(page.getByText("No structural issues found.")).toBeVisible();

    // The tree starts collapsed, expands groups, and offers an explicit Edit
    // button alongside the title link.
    await expect(
      page.getByRole("link", { name: "White Belt", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: `Expand: Your Journey ${suffix}` })
      .click();
    await expect(
      page.getByRole("link", { name: "White Belt", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: `Edit: Your Journey ${suffix}` }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("link", { name: "White Belt", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: `Collapse: Your Journey ${suffix}` })
      .click();

    // "Add child" focuses the new-page form with that parent preselected.
    await page
      .getByRole("link", { name: `Add child: Your Journey ${suffix}` })
      .click();
    await page.waitForURL(/parentId=/);
    const addChildParentId = new URL(page.url()).searchParams.get("parentId");
    await expect(page.locator("#new-page-parent")).toHaveValue(
      addChildParentId!,
    );
    await expect(page.locator("#new-page-title")).toBeFocused();
    await page.goto("/admin/learning");

    // Group pages have no slug input (disabled), so saving one exercises the
    // null-field path in the update schema.
    await page
      .getByRole("link", { name: `Your Journey ${suffix}`, exact: true })
      .click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
    await page.locator("#page-menu-label").fill(`Journey ${suffix}`);
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
    await expect(page.getByText("All changes saved.")).toBeVisible();
    // With the dirty state cleared, leaving the editor needs no confirmation.
    await page.getByRole("link", { name: "Back to pages" }).click();
    await page.waitForURL("**/admin/learning");

    await page.locator("#new-page-title").fill(`Admin E2E Page ${suffix}`);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);

    // Text color from the palette wraps the selection. Typing shortcut letters
    // (S/C/P/I) inside the MDX editor must stay in the editor, not navigate.
    const editor = page.locator('[contenteditable="true"]');
    await editor.click();
    await page.keyboard.type("Color me spic");
    await expect(page).toHaveURL(/\/admin\/learning\/[a-z0-9]+$/);
    await page.keyboard.press("Control+A");
    await page.getByRole("button", { name: "Text color" }).click();
    await page.getByRole("button", { name: "#c81e1e" }).click();
    await expect(page.locator('input[name="bodyMarkdown"]')).toHaveValue(
      /:color\[Color me spic\]\{color="#c81e1e"\}/,
    );

    await page.getByLabel("Summary").fill("Created by the e2e suite.");

    // System routes cannot be shadowed by a content slug.
    await page.locator("#page-slug").fill("schedule");
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(
      page.getByText(/reserved by the learning portal/).first(),
    ).toBeVisible();
    await page.locator("#page-slug").fill(`admin-e2e-${suffix}`);
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
    // Wait for the post-save remount so the next edits are not lost.
    await page.reload();

    // Only unlisted YouTube links are accepted.
    await page.locator("#page-video").fill("https://vimeo.com/123456789");
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(
      page.getByText(/self-hosted video is not supported/).first(),
    ).toBeVisible();
    await page.locator("#page-video").fill("https://youtu.be/dQw4w9WgXcQ");
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    // Let the post-save remount settle before editing the grants list.
    await page.reload();

    // Image upload and authenticated delivery.
    const pageId = page.url().split("/").pop()!;

    // Grant the page to a specific student ahead of rank. The picker shows
    // email + disciplines as context and searches them too.
    const grantCheckbox = page.getByRole("checkbox", {
      name: `Content Kid${suffix}`,
    });
    await page.locator("#grants-filter").fill(learnerEmail);
    await expect(grantCheckbox).toBeVisible();
    await expect(page.locator("#grants").getByText(learnerEmail)).toBeVisible();
    await page.locator("#grants-filter").fill("");
    await grantCheckbox.check();
    await expect(grantCheckbox).toBeChecked();
    await expect(page.locator('input[name="studentIds"]')).toHaveValue(
      new RegExp(studentId),
    );
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect
      .poll(async () => {
        const grant = await prisma.learningPageStudentAccess.findFirst({
          where: { pageId, studentId },
          select: { studentId: true },
        });
        return grant?.studentId ?? null;
      })
      .toBe(studentId);

    const upload = await page.request.post("/api/learning/uploads", {
      multipart: {
        pageId,
        file: {
          name: "dot.png",
          mimeType: "image/png",
          buffer: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            "base64",
          ),
        },
      },
    });
    expect(upload.ok()).toBe(true);
    const uploaded = (await upload.json()) as { url: string };
    const asset = await page.request.get(uploaded.url);
    expect(asset.status()).toBe(200);

    // An image that was uploaded but never inserted is offered for cleanup.
    await page.goto(`/admin/learning/${pageId}`);
    await page.getByRole("button", { name: /Remove 1 unused image/ }).click();
    await page.getByRole("button", { name: "Remove unused images" }).click();
    await expect(
      page.getByText(/Removed 1 unused image/).first(),
    ).toBeVisible();
    expect((await page.request.get(uploaded.url)).status()).toBe(404);

    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("Published").first()).toBeVisible();

    await page.getByRole("link", { name: "Preview" }).click();
    await page.waitForURL(/\/admin\/learning\/preview\//);
    await expect(page.getByText("Created by the e2e suite.")).toBeVisible();
    await expect(page.locator('span[style*="color"]')).toContainText(
      "Color me",
    );
    const preview = page.locator(
      'iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]',
    );
    await expect(preview).toBeVisible();
    // A full document load carries the CSP header (client nav does not).
    const previewResponse = await page.goto(page.url());
    expect(previewResponse?.headers()["content-security-policy"]).toContain(
      "frame-src https://www.youtube-nocookie.com",
    );
  });

  test("the editor toolbar stays visible while scrolling a long body", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/learning");
    await page.locator("#new-page-title").fill(`Sticky Toolbar ${suffix}`);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);

    const editor = page.locator('[contenteditable="true"]');
    await editor.click();
    await page.keyboard.insertText("Long paragraph text.\n\n".repeat(45));
    const editorBox = await editor.boundingBox();
    expect(editorBox!.height).toBeGreaterThan(900);
    const toolbar = page.locator(".mdxeditor-toolbar");
    await page.evaluate(() => {
      const editorElement = document.querySelector('[contenteditable="true"]')!;
      const rect = editorElement.getBoundingClientRect();
      const target = Math.min(
        rect.top + window.scrollY + 500,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      window.scrollTo({ top: target, behavior: "instant" });
    });
    await expect
      .poll(async () => (await toolbar.boundingBox())?.y ?? 9999)
      .toBeLessThan(220);
    await expect(toolbar).toBeVisible();
    await expect(
      toolbar.getByRole("button", { name: "Text color" }),
    ).toBeVisible();
  });

  test("edits typed while a save is in flight are preserved", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/learning");
    await page.locator("#new-page-title").fill(`Save Race E2E ${suffix}`);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
    const pageId = page.url().split("/").pop()!;

    await page.locator("#page-title").fill(`First Save ${suffix}`);
    let delayed = false;
    await page.route("**/admin/learning/**", async (route) => {
      if (route.request().method() === "POST" && !delayed) {
        delayed = true;
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      await route.continue();
    });
    await page.getByRole("button", { name: "Save page" }).first().click();
    await page.locator("#page-title").fill(`Newer Edit ${suffix}`);
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect(page.locator("#page-title")).toHaveValue(
      `Newer Edit ${suffix}`,
    );
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.unroute("**/admin/learning/**");

    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
    await expect
      .poll(async () =>
        prisma.learningPage.findUnique({
          where: { id: pageId },
          select: { title: true },
        }),
      )
      .toEqual({ title: `Newer Edit ${suffix}` });
  });

  test("saving complex Markdown stays clean after the editor remounts", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/learning");
    await page.locator("#new-page-title").fill(`Normalize E2E ${suffix}`);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
    const pageId = page.url().split("/").pop()!;
    const complexMarkdown = [
      "## Guard passes",
      "",
      "",
      "",
      "| Move | Belt |",
      "|------|------|",
      "| Hip throw | White |",
      "",
      ":::center",
      "Focus on posture",
      ":::",
      "",
      ':color[Keep calm]{color="#c81e1e"}',
    ].join("\n");
    await prisma.learningPage.update({
      where: { id: pageId },
      data: { bodyMarkdown: complexMarkdown },
    });
    await page.reload();

    const editor = page.getByRole("textbox", { name: "editable markdown" });
    const history = page.locator("#history");
    await expect(editor).toContainText("Guard passes");
    await page.locator("#page-title").fill(`Normalize Edited ${suffix}`);
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.evaluate(() => {
      document
        .querySelector('[aria-label="editable markdown"]')
        ?.setAttribute("data-e2e-before-save", "1");
    });
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect(page.locator("#page-title")).toHaveValue(
      `Normalize Edited ${suffix}`,
    );
    // Wait for the post-save refresh (Version 2) and editor remount, then
    // confirm its mount normalisation did not re-mark the page dirty.
    await expect(history.getByText("Version 2")).toBeVisible();
    await expect(page.locator("[data-e2e-before-save]")).toHaveCount(0);
    await expect(editor).toContainText("Guard passes");
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
    await expect(page.getByText("All changes saved.")).toBeVisible();
    await expect(page.locator('input[name="bodyMarkdown"]')).toHaveValue(
      /Guard passes/,
    );

    // Real user edits in the body still mark the form dirty.
    await page.getByRole("heading", { name: "Guard passes" }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Edited");
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    await page.evaluate(() => {
      document
        .querySelector('[aria-label="editable markdown"]')
        ?.setAttribute("data-e2e-before-save", "1");
    });
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect(history.getByText("Version 3")).toBeVisible();
    await expect(page.locator("[data-e2e-before-save]")).toHaveCount(0);
    await expect(page.locator('input[name="bodyMarkdown"]')).toHaveValue(
      /Guard passes Edited/,
    );
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);

    // Restoring complex Markdown also remounts the editor without dirtying it.
    await page.evaluate(() => {
      document
        .querySelector('[aria-label="editable markdown"]')
        ?.setAttribute("data-e2e-before-save", "1");
    });
    const v2Row = history
      .locator("li")
      .filter({ hasText: "Version 2" })
      .first();
    await v2Row.getByRole("button", { name: "Restore" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Restore version" })
      .click();
    await expect(page.getByText("Restored version 2.").first()).toBeVisible();
    await expect(history.getByText("Version 4")).toBeVisible();
    await expect(page.locator("[data-e2e-before-save]")).toHaveCount(0);
    await expect(editor).toContainText("Guard passes");
    await expect(editor).not.toContainText("Guard passes Edited");
    await expect(page.locator('input[name="bodyMarkdown"]')).not.toHaveValue(
      /Guard passes Edited/,
    );
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
    await page.getByRole("link", { name: "Back to pages" }).click();
    await page.waitForURL("**/admin/learning");
  });

  test("grant picker shows and can remove inactive student grants", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    const email = `inactive-grant-${suffix}@example.test`;
    const student = await prisma.student.create({
      data: {
        firstName: "Inactive",
        lastName: `Grant${suffix}`,
        email,
        status: "INACTIVE",
      },
      select: { id: true },
    });
    const title = `Inactive Grant E2E ${suffix}`;
    let pageId = "";
    try {
      await page.goto("/admin/learning");
      await page.locator("#new-page-title").fill(title);
      await page.getByRole("button", { name: "Add page" }).click();
      await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
      pageId = page.url().split("/").pop()!;
      await prisma.learningPageStudentAccess.create({
        data: { pageId, studentId: student.id },
      });

      await page.reload();
      await page.locator("#grants-filter").fill(email);
      const grants = page.locator("#grants");
      const checkbox = grants.getByRole("checkbox", {
        name: new RegExp(`Inactive Grant${suffix}`),
      });
      await expect(checkbox).toBeVisible();
      await expect(checkbox).toBeChecked();
      await expect(grants.getByText("Inactive", { exact: true })).toBeVisible();

      await checkbox.click();
      await expect(page.getByText("Unsaved changes")).toBeVisible();
      await page.getByRole("button", { name: "Save page" }).first().click();
      await expect(page.getByText("Page saved.").first()).toBeVisible();
      await expect
        .poll(async () => {
          return prisma.learningPageStudentAccess.count({
            where: { pageId, studentId: student.id },
          });
        })
        .toBe(0);
    } finally {
      if (pageId) {
        await prisma.learningPage
          .deleteMany({ where: { id: pageId } })
          .catch(() => undefined);
      }
      await prisma.student
        .deleteMany({ where: { id: student.id } })
        .catch(() => undefined);
    }
  });

  test("kind switches preserve unsaved body and video edits", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    const title = `Kind Switch E2E ${suffix}`;
    await page.goto("/admin/learning");
    await page.locator("#new-page-title").fill(title);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
    const pageId = page.url().split("/").pop()!;
    const body = page.locator('input[name="bodyMarkdown"]');
    const videoUrl = "https://youtu.be/dQw4w9WgXcQ";

    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("Unsaved kind body");
    await expect(body).toHaveValue(/Unsaved kind body/);
    await page.locator("#page-video").fill(videoUrl);

    await page.locator("#page-kind").selectOption("GROUP");
    await expect(body).toHaveValue(/Unsaved kind body/);
    await page.locator("#page-kind").selectOption("CONTENT");
    await expect(body).toHaveValue(/Unsaved kind body/);
    await expect(page.locator("#page-video")).toHaveValue(videoUrl);

    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect
      .poll(async () => {
        const saved = await prisma.learningPage.findUnique({
          where: { id: pageId },
          select: { bodyMarkdown: true, videoId: true, kind: true },
        });
        return saved
          ? `${saved.kind}|${saved.videoId ?? ""}|${saved.bodyMarkdown}`
          : "";
      })
      .toContain("CONTENT|dQw4w9WgXcQ|");
    await expect(page.locator("#history").getByText("Version 2")).toBeVisible();

    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" second edit");
    await expect(body).toHaveValue(/Unsaved kind body second edit/);

    await page.locator("#page-kind").selectOption("GROUP");
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();
    await expect
      .poll(async () => {
        const saved = await prisma.learningPage.findUnique({
          where: { id: pageId },
          select: { bodyMarkdown: true, kind: true },
        });
        return saved ? `${saved.kind}|${saved.bodyMarkdown}` : "";
      })
      .toContain("GROUP|Unsaved kind body second edit");

    await page.locator("#page-kind").selectOption("CONTENT");
    await expect(page.locator('input[name="bodyMarkdown"]')).toHaveValue(
      /Unsaved kind body second edit/,
    );
  });

  test("returning to Add child after creating a page scrolls and focuses the form", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    await page.goto("/admin/learning");
    await page
      .getByRole("button", { name: `Expand: Your Journey ${suffix}` })
      .click();
    await page
      .getByRole("link", { name: `Add child: Your Journey ${suffix}` })
      .click();
    await page.waitForURL(/parentId=/);
    await page.locator("#new-page-title").fill(`Add Child Back ${suffix}`);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);

    await page.goBack();
    await page.waitForURL(/parentId=/);
    await expect(page.locator("#new-page-title")).toBeFocused();
    await expect
      .poll(async () =>
        page
          .locator("#new-page")
          .evaluate((element) => element.getBoundingClientRect().top),
      )
      .toBeLessThan(200);
  });

  test("page history lists saved versions and restores an earlier one", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    const originalTitle = `History E2E ${suffix}`;
    await page.goto("/admin/learning");
    await page.locator("#new-page-title").fill(originalTitle);
    await page.getByRole("button", { name: "Add page" }).click();
    await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);

    await page.locator("#page-title").fill(`History E2E Updated ${suffix}`);
    await page.getByRole("button", { name: "Save page" }).first().click();
    await expect(page.getByText("Page saved.").first()).toBeVisible();

    const history = page.locator("#history");
    await expect(history.getByText("Version 2")).toBeVisible();
    await expect(history.getByText("Version 1")).toBeVisible();
    const oldRow = history
      .locator("li")
      .filter({ hasText: "Version 1" })
      .first();
    await oldRow.getByRole("button", { name: "Restore" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Restore version" })
      .click();
    await expect(page.getByText("Restored version 1.").first()).toBeVisible();
    await expect(page.locator("#page-title")).toHaveValue(originalTitle);
    await expect(history.getByText("Version 3")).toBeVisible();

    // Restoring confirms discarding unsaved edits and still applies the
    // restored server state.
    await page.locator("#page-title").fill(`Unsaved Dirty ${suffix}`);
    await expect(page.getByText("Unsaved changes")).toBeVisible();
    const updatedRow = history
      .locator("li")
      .filter({ hasText: "Version 2" })
      .first();
    await updatedRow.getByRole("button", { name: "Restore" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Restore version" })
      .click();
    await expect(page.getByText("Restored version 2.").first()).toBeVisible();
    await expect(page.locator("#page-title")).toHaveValue(
      `History E2E Updated ${suffix}`,
    );
    await expect(page.getByText("Unsaved changes")).toHaveCount(0);
  });

  test("editor wraps selections and maps formatting shortcuts", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(E2E_ADMIN_EMAIL);
    await page.getByLabel("Password").fill(E2E_ADMIN_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/dashboard");

    const createPage = async (title: string) => {
      await page.goto("/admin/learning");
      await page.locator("#new-page-title").fill(title);
      await page.getByRole("button", { name: "Add page" }).click();
      await page.waitForURL(/\/admin\/learning\/[a-z0-9]+$/);
    };
    const body = page.locator('input[name="bodyMarkdown"]');

    await createPage(`Editor Bold E2E ${suffix}`);
    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("Bold me");
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+B");
    await expect(body).toHaveValue(/(\*\*|__)Bold me(\*\*|__)/);

    // The palette wraps existing bold Markdown instead of flattening it.
    await page.getByRole("button", { name: "Text color" }).click();
    await page.getByRole("button", { name: "#c81e1e" }).click();
    await expect(body).toHaveValue(
      /:color\[(\*\*|__)Bold me(\*\*|__)\]\{color="#c81e1e"\}/,
    );
    // The coloured text renders inline in the editor and inherits onto bold.
    await expect(page.locator(".learning-color-content")).toHaveCSS(
      "display",
      "inline",
    );
    await expect(page.locator(".learning-color-content")).toHaveCSS(
      "color",
      "rgb(200, 30, 30)",
    );
    await expect(page.locator(".learning-color-content strong")).toHaveCSS(
      "color",
      "rgb(200, 30, 30)",
    );

    // Text color is inline; a block selection is rejected without losing it.
    await createPage(`Editor Blocks E2E ${suffix}`);
    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("First paragraph");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Second paragraph");
    await page.keyboard.press("Control+A");
    await page.getByRole("button", { name: "Text color" }).click();
    await page.getByRole("button", { name: "#1d4ed8" }).click();
    await expect(
      page.getByText("Text color applies within one paragraph."),
    ).toBeVisible();
    await expect(body).toHaveValue(/First paragraph/);
    await expect(body).toHaveValue(/Second paragraph/);
    await page.keyboard.press("Escape");

    await createPage(`Editor Center E2E ${suffix}`);
    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("Centered block");
    await page.keyboard.press("Control+A");
    await page.getByRole("button", { name: "Center block" }).click();
    await expect(body).toHaveValue(/:::center\nCentered block/);

    await createPage(`Editor Highlight E2E ${suffix}`);
    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("Highlight me");
    await page.keyboard.press("Control+A");
    await page.getByRole("radio", { name: "Highlight" }).click();
    await expect(body).toHaveValue(/==Highlight me==/);

    await createPage(`Editor Color E2E ${suffix}`);
    await expect(
      page.getByRole("button", { name: "Center block" }).locator("svg"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Text color" }).locator("svg"),
    ).toBeVisible();
    await expect(page.locator(".mdxeditor-toolbar")).toBeVisible();
    await expect(page.locator(".mdxeditor-toolbar")).toHaveCSS(
      "position",
      "sticky",
    );

    // With a bare cursor, text color asks for a selection instead of inserting
    // an unexplained block.
    await page.getByRole("button", { name: "Text color" }).click();
    await page.getByRole("button", { name: "#c81e1e" }).click();
    await expect(
      page.getByText("Select the text you want to color first."),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("alpha bravo charlie");
    await page.keyboard.press("Control+Home");
    for (let index = 0; index < 6; index += 1) {
      await page.keyboard.press("ArrowRight");
    }
    for (let index = 0; index < 5; index += 1) {
      await page.keyboard.press("Shift+ArrowRight");
    }
    await page.getByRole("button", { name: "Text color" }).click();
    await page.getByRole("button", { name: "#c81e1e" }).click();
    await expect(body).toHaveValue(
      /alpha :color\[bravo\]\{color="#c81e1e"\} charlie/,
    );

    // The image dialog's native file picker uses the themed button styling.
    await page.getByRole("button", { name: "Insert image" }).click();
    const fileInput = page.locator('input[type="file"]');
    await expect(fileInput).toBeVisible();
    const pickerBackground = await fileInput.evaluate(
      (element) =>
        getComputedStyle(element, "::file-selector-button").backgroundColor,
    );
    expect(pickerBackground).not.toBe("rgba(0, 0, 0, 0)");
    await page.getByRole("button", { name: "Cancel" }).click();

    // The source toggle swaps the editing surface for raw Markdown.
    await page.getByRole("radio", { name: "Source mode" }).click();
    await expect(page.locator(".cm-content")).toContainText(
      ':color[bravo]{color="#c81e1e"}',
    );
  });
});
