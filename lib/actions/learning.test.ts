import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const tx = {
    learningPage: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    learningPageRule: { deleteMany: vi.fn(), createMany: vi.fn() },
    learningPageStudentAccess: { deleteMany: vi.fn(), createMany: vi.fn() },
    learningPageRevision: {
      findFirst: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
  };
  return {
    tx,
    getLearningContext: vi.fn(),
    cookies: vi.fn(),
    getLearningMenu: vi.fn(),
    requireAnyPermission: vi.fn(),
    requirePermission: vi.fn(),
    hasPermission: vi.fn(() => true),
    getTranslations: vi.fn(async () => (key: string) => key),
    logAudit: vi.fn(),
    hasLearningSchedulePage: vi.fn(),
    isLearningEnabled: vi.fn(),
    prisma: {
      $transaction: vi.fn(),
      learningPage: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      learningPageRevision: { findFirst: vi.fn() },
      learningPageRule: {
        findFirst: vi.fn(),
      },
      discipline: { findUnique: vi.fn() },
      beltRangeEntry: { findUnique: vi.fn() },
      student: { findMany: vi.fn() },
    },
  };
});

vi.mock("@/lib/auth", () => ({
  requireAnyPermission: mocks.requireAnyPermission,
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/permissions", () => ({
  PERMISSIONS: {
    LEARNING_VIEW: "learning:view",
    LEARNING_AUTHOR: "learning:author",
    LEARNING_MANAGE: "learning:manage",
    LEARNING_INVITE: "learning:invite",
  },
  hasPermission: mocks.hasPermission,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/db/audit", () => ({
  logAudit: mocks.logAudit,
  AUDIT_ACTIONS: {
    CREATE_LEARNING_PAGE: "CREATE_LEARNING_PAGE",
    UPDATE_LEARNING_PAGE: "UPDATE_LEARNING_PAGE",
    PUBLISH_LEARNING_PAGE: "PUBLISH_LEARNING_PAGE",
    UNPUBLISH_LEARNING_PAGE: "UNPUBLISH_LEARNING_PAGE",
    CLEANUP_LEARNING_ASSETS: "CLEANUP_LEARNING_ASSETS",
    DELETE_LEARNING_PAGE: "DELETE_LEARNING_PAGE",
    SET_LEARNING_HOME: "SET_LEARNING_HOME",
    MOVE_LEARNING_PAGE: "MOVE_LEARNING_PAGE",
  },
}));
vi.mock("@/lib/storage", () => ({ getStorage: vi.fn() }));
vi.mock("@/lib/learner-auth", () => ({
  getLearnerSession: vi.fn(),
  learnerCookieSecure: false,
}));
vi.mock("@/lib/learning/context", () => ({
  getLearningContext: mocks.getLearningContext,
}));
vi.mock("@/lib/db/learners", () => ({ listAccessibleStudents: vi.fn() }));
vi.mock("@/lib/db/learning", () => ({
  uniqueLearningSlug: vi.fn(),
  listUnusedLearningAssets: vi.fn(),
  hasLearningSchedulePage: mocks.hasLearningSchedulePage,
  getLearningMenu: mocks.getLearningMenu,
}));
vi.mock("@/lib/settings", () => ({
  isLearningEnabled: mocks.isLearningEnabled,
}));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const {
  cleanupLearningAssetsAction,
  createLearningPageAction,
  deleteLearningPageAction,
  moveLearningPageAction,
  publishLearningPageAction,
  recordLearningPageVisitAction,
  restoreLearningPageRevisionAction,
  setLearningHomePageAction,
  unpublishLearningPageAction,
  updateLearningPageAction,
} = await import("./learning");

const SNAPSHOT = {
  title: "White Belt",
  menuLabel: null,
  slug: "white-belt",
  summary: null,
  bodyMarkdown: "Restored body",
  videoId: null,
  kind: "CONTENT",
  parentId: null,
  sortOrder: 0,
  showInMenu: true,
  rules: [],
  studentIds: [],
};

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAnyPermission.mockResolvedValue({
    id: "staff-1",
    permissions: ["learning:author", "learning:manage"],
  });
  mocks.requirePermission.mockResolvedValue({
    id: "staff-1",
    permissions: ["learning:author", "learning:manage"],
  });
  mocks.hasPermission.mockReturnValue(true);
  mocks.prisma.learningPage.findUnique.mockImplementation(
    async (args: {
      where: { id?: string; slug?: string };
      select?: Record<string, unknown>;
    }) => {
      if (args.where.slug) return null;
      if (args.select?._count)
        return { id: "page-1", status: "DRAFT", _count: { children: 0 } };
      return null;
    },
  );
  mocks.prisma.learningPage.findFirst.mockResolvedValue(null);
  mocks.prisma.learningPage.findMany.mockResolvedValue([]);
  mocks.hasLearningSchedulePage.mockResolvedValue(false);
  mocks.isLearningEnabled.mockResolvedValue(true);
  mocks.getLearningContext.mockResolvedValue({
    accountId: "account-1",
    email: "learner@example.test",
    students: [{ id: "student-1", firstName: "Maya", lastName: "Patel" }],
    activeStudentId: "student-1",
    activeStudentName: "Maya Patel",
  });
  mocks.getLearningMenu.mockResolvedValue([]);
  mocks.cookies.mockResolvedValue({
    get: vi.fn(),
    set: vi.fn(),
  });
  mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
    revision: 1,
    snapshot: SNAPSHOT,
  });
  mocks.prisma.$transaction.mockImplementation(
    (callback: (tx: typeof mocks.tx) => Promise<unknown>) => callback(mocks.tx),
  );
  mocks.tx.learningPage.findUnique.mockResolvedValue({
    ...SNAPSHOT,
    rules: [],
    studentGrants: [],
  });
  mocks.tx.learningPageRevision.findFirst.mockResolvedValue({ revision: 2 });
  mocks.tx.learningPageRevision.create.mockResolvedValue({});
  mocks.tx.learningPageRevision.deleteMany.mockResolvedValue({ count: 0 });
  mocks.prisma.student.findMany.mockResolvedValue([]);
  mocks.prisma.discipline.findUnique.mockResolvedValue({ id: "discipline-1" });
  mocks.prisma.beltRangeEntry.findUnique.mockResolvedValue({
    disciplineId: "discipline-1",
  });
  mocks.logAudit.mockResolvedValue(undefined);
});

describe("restoreLearningPageRevisionAction", () => {
  it("restores a snapshot as a new version and audits it", async () => {
    const result = await restoreLearningPageRevisionAction(
      undefined,
      form({ pageId: "page-1", revisionId: "rev-1" }),
    );
    expect(result).toEqual({ ok: true, message: "restored" });
    expect(mocks.tx.learningPage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "page-1" },
        data: expect.objectContaining({
          title: "White Belt",
          bodyMarkdown: "Restored body",
          updatedById: "staff-1",
        }),
      }),
    );
    expect(mocks.tx.learningPageRevision.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pageId: "page-1",
          revision: 3,
          title: "White Belt",
        }),
      }),
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "UPDATE_LEARNING_PAGE",
      "LearningPage",
      "page-1",
      { restoredFromRevision: 1, title: "White Belt" },
    );
  });

  it("rejects malformed snapshots without changing the page", async () => {
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { title: "" },
    });
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.invalid" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("blocks restoring a published page without manage permission", async () => {
    mocks.requireAnyPermission.mockResolvedValue({
      id: "trainer-1",
      permissions: ["learning:author"],
    });
    mocks.requirePermission.mockResolvedValue({
      id: "trainer-1",
      permissions: ["learning:author"],
    });
    mocks.hasPermission.mockReturnValue(false);
    mocks.prisma.learningPage.findUnique.mockImplementation(
      async (args: {
        where: { id?: string; slug?: string };
        select?: Record<string, unknown>;
      }) => {
        if (args.select?._count) {
          return {
            id: "page-1",
            status: "PUBLISHED",
            _count: { children: 0 },
          };
        }
        return null;
      },
    );
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.publishedLocked" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns a translated error when the snapshot parent no longer exists", async () => {
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, parentId: "missing-parent" },
    });
    mocks.prisma.learningPage.findUnique.mockImplementation(
      async (args: {
        where: { id?: string; slug?: string };
        select?: Record<string, unknown>;
      }) => {
        if (args.select?._count) {
          return { id: "page-1", status: "DRAFT", _count: { children: 0 } };
        }
        if (args.where.id === "missing-parent") return null;
        return null;
      },
    );
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.missingParent" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("returns not found for invalid ids or missing revisions", async () => {
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "bad id!", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.notFound" });
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue(null);
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.notFound" });
  });

  it("rejects a restore that would exceed the four-level tree depth", async () => {
    mocks.prisma.learningPage.findMany.mockImplementation(
      async (args: { where?: { parentId?: { in?: string[] } } }) => {
        const parent = args.where?.parentId?.in?.[0];
        if (parent === "page-1") return [{ id: "child-1" }];
        if (parent === "child-1") return [{ id: "child-2" }];
        if (parent === "child-2") return [{ id: "child-3" }];
        if (parent === "child-3") return [{ id: "child-4" }];
        return [];
      },
    );
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.depth" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("allows restoring a page at the fourth tree level", async () => {
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, parentId: "parent-3" },
    });
    mocks.prisma.learningPage.findUnique.mockImplementation(
      async (args: { where: { id?: string; slug?: string } }) => {
        if (args.where.slug) return null;
        if (args.where.id === "parent-3") {
          return { id: "parent-3", parentId: "parent-2", kind: "GROUP" };
        }
        if (args.where.id === "parent-2") {
          return { id: "parent-2", parentId: "parent-1", kind: "GROUP" };
        }
        if (args.where.id === "parent-1") {
          return { id: "parent-1", parentId: null, kind: "GROUP" };
        }
        return { id: "page-1", status: "DRAFT", _count: { children: 0 } };
      },
    );
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ ok: true, message: "restored" });
    expect(mocks.prisma.$transaction).toHaveBeenCalled();
  });

  it("rejects reserved or taken slugs from a snapshot", async () => {
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, slug: "search" },
    });
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.slugReserved" });

    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, slug: "taken" },
    });
    mocks.prisma.learningPage.findUnique.mockImplementation(
      async (args: { where: { id?: string; slug?: string } }) => {
        if (args.where.slug) return { id: "other-page" };
        return { id: "page-1", status: "DRAFT", _count: { children: 0 } };
      },
    );
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.slugTaken" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("validates restored rules, video and student grants", async () => {
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: {
        ...SNAPSHOT,
        rules: [{ disciplineId: "discipline-1", minimumBeltId: null }],
      },
    });
    mocks.prisma.discipline.findUnique.mockResolvedValueOnce(null);
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.invalid" });

    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: {
        ...SNAPSHOT,
        rules: [{ disciplineId: "discipline-1", minimumBeltId: "belt-1" }],
      },
    });
    mocks.prisma.beltRangeEntry.findUnique.mockResolvedValueOnce({
      disciplineId: "other-discipline",
    });
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.belt" });

    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, videoId: "not-a-youtube-link" },
    });
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.video" });

    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, studentIds: ["deleted-student"] },
    });
    mocks.prisma.student.findMany.mockResolvedValueOnce([]);
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.invalid" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("blocks restoring a schedule snapshot with children or an existing schedule", async () => {
    mocks.prisma.learningPageRevision.findFirst.mockResolvedValue({
      revision: 1,
      snapshot: { ...SNAPSHOT, kind: "SCHEDULE", slug: null },
    });
    mocks.prisma.learningPage.findUnique.mockImplementation(
      async (args: {
        where: { id?: string };
        select?: Record<string, unknown>;
      }) => {
        if (args.select?._count) {
          return { id: "page-1", status: "DRAFT", _count: { children: 2 } };
        }
        return null;
      },
    );
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.hasChildren" });

    mocks.prisma.learningPage.findUnique.mockImplementation(
      async (args: { select?: Record<string, unknown> }) => {
        if (args.select?._count) {
          return { id: "page-1", status: "DRAFT", _count: { children: 0 } };
        }
        return null;
      },
    );
    mocks.hasLearningSchedulePage.mockResolvedValue(true);
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.scheduleExists" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("prunes revisions older than the latest 50 when recording a restore", async () => {
    mocks.tx.learningPageRevision.findFirst.mockResolvedValue({ revision: 51 });
    await restoreLearningPageRevisionAction(
      undefined,
      form({ pageId: "page-1", revisionId: "rev-1" }),
    );
    expect(mocks.tx.learningPageRevision.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ revision: 52 }),
      }),
    );
    expect(mocks.tx.learningPageRevision.deleteMany).toHaveBeenCalledWith({
      where: { pageId: "page-1", revision: { lt: 3 } },
    });
  });
});

describe("recordLearningPageVisitAction", () => {
  it("records a visible menu content page per active student", async () => {
    mocks.getLearningMenu.mockResolvedValue([
      {
        id: "page-1",
        kind: "CONTENT",
        title: "White Belt",
        label: "White Belt",
        slug: "white-belt",
        summary: null,
        state: "VISIBLE",
        required: null,
        children: [],
      },
    ]);
    const set = vi.fn();
    mocks.cookies.mockResolvedValue({ get: vi.fn(), set });
    await recordLearningPageVisitAction("page-1");
    expect(set).toHaveBeenCalledWith(
      "learning_last_page",
      JSON.stringify({ "student-1": "page-1" }),
      expect.objectContaining({
        httpOnly: true,
        path: "/learn",
        sameSite: "lax",
      }),
    );
  });

  it("ignores hidden, locked, home and invalid page ids", async () => {
    const set = vi.fn();
    mocks.cookies.mockResolvedValue({ get: vi.fn(), set });
    mocks.getLearningMenu.mockResolvedValue([
      {
        id: "locked-page",
        kind: "CONTENT",
        title: "Red Belt",
        label: "Red Belt",
        slug: "red-belt",
        summary: null,
        state: "LOCKED",
        required: null,
        children: [],
      },
    ]);
    await recordLearningPageVisitAction("locked-page");
    await recordLearningPageVisitAction("not-in-menu");
    await recordLearningPageVisitAction("bad id!");
    expect(set).not.toHaveBeenCalled();
  });
});

describe("updateLearningPageAction", () => {
  it("records a revision snapshot on each saved edit", async () => {
    const result = await updateLearningPageAction(
      undefined,
      form({
        pageId: "page-1",
        title: "White Belt",
        menuLabel: "",
        slug: "white-belt",
        summary: "",
        bodyMarkdown: "Updated body",
        videoUrl: "",
        kind: "CONTENT",
        parentId: "",
        sortOrder: "0",
        showInMenu: "on",
        rules: "[]",
        studentIds: "[]",
      }),
    );
    expect(result).toEqual({ ok: true, message: "saved" });
    expect(mocks.tx.learningPageRevision.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pageId: "page-1",
          revision: 3,
          title: "White Belt",
        }),
      }),
    );
  });
});

describe("learning content disabled guards", () => {
  it("blocks update, restore, publish, unpublish, cleanup, delete, home, move and visit actions", async () => {
    mocks.isLearningEnabled.mockResolvedValue(false);
    const pageForm = form({ pageId: "page-1" });
    expect(await updateLearningPageAction(undefined, pageForm)).toEqual({
      error: "errors.learningDisabled",
    });
    expect(
      await restoreLearningPageRevisionAction(
        undefined,
        form({ pageId: "page-1", revisionId: "rev-1" }),
      ),
    ).toEqual({ error: "errors.learningDisabled" });
    expect(await publishLearningPageAction(undefined, pageForm)).toEqual({
      error: "errors.learningDisabled",
    });
    expect(await unpublishLearningPageAction(undefined, pageForm)).toEqual({
      error: "errors.learningDisabled",
    });
    expect(await cleanupLearningAssetsAction(undefined, pageForm)).toEqual({
      error: "errors.learningDisabled",
    });
    expect(await deleteLearningPageAction(undefined, pageForm)).toEqual({
      error: "errors.learningDisabled",
    });
    await setLearningHomePageAction(pageForm);
    await moveLearningPageAction(form({ pageId: "page-1", direction: "up" }));
    await recordLearningPageVisitAction("page-1");
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("cleanupLearningAssetsAction validation", () => {
  it("rejects an over-long body payload before scanning assets", async () => {
    mocks.prisma.learningPage.findUnique.mockResolvedValueOnce({
      title: "Page",
      status: "DRAFT",
      bodyMarkdown: "",
    });
    const result = await cleanupLearningAssetsAction(
      undefined,
      form({ pageId: "page-1", bodyMarkdown: "x".repeat(200_001) }),
    );
    expect(result).toEqual({ error: "errors.invalid" });
  });
});

describe("deleteLearningPageAction", () => {
  it("records the page title snapshot for audit after deletion", async () => {
    mocks.prisma.learningPage.findUnique.mockResolvedValueOnce({
      id: "page-1",
      title: "White Belt",
      _count: { children: 0 },
      assets: [],
    });
    await deleteLearningPageAction(undefined, form({ pageId: "page-1" }));
    expect(mocks.prisma.learningPage.delete).toHaveBeenCalledWith({
      where: { id: "page-1" },
    });
    expect(mocks.logAudit).toHaveBeenCalledWith(
      "staff-1",
      "DELETE_LEARNING_PAGE",
      "LearningPage",
      "page-1",
      { title: "White Belt" },
    );
  });
});

describe("createLearningPageAction", () => {
  it("refuses all page mutations while learning content is disabled", async () => {
    mocks.isLearningEnabled.mockResolvedValue(false);
    const result = await createLearningPageAction(
      undefined,
      form({ title: "Hidden page", kind: "CONTENT", parentId: "" }),
    );
    expect(result).toEqual({ error: "errors.learningDisabled" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a second schedule page on the server", async () => {
    mocks.hasLearningSchedulePage.mockResolvedValue(true);
    const result = await createLearningPageAction(
      undefined,
      form({ title: "Another schedule", kind: "SCHEDULE", parentId: "" }),
    );
    expect(result).toEqual({ error: "errors.scheduleExists" });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("learning stale id handling", () => {
  it("returns notFound when the page transaction loses the row", async () => {
    mocks.prisma.$transaction.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    const result = await updateLearningPageAction(
      undefined,
      form({
        pageId: "page-1",
        title: "White Belt",
        menuLabel: "",
        slug: "white-belt",
        summary: "",
        bodyMarkdown: "Updated body",
        videoUrl: "",
        kind: "CONTENT",
        parentId: "",
        sortOrder: "0",
        showInMenu: "on",
        rules: "[]",
        studentIds: "[]",
      }),
    );
    expect(result).toEqual({ error: "errors.notFound" });
  });

  it("ignores stale home and move updates", async () => {
    mocks.prisma.$transaction.mockRejectedValueOnce(
      new Error("Record to update not found."),
    );
    await expect(
      setLearningHomePageAction(form({ pageId: "page-1" })),
    ).resolves.toBeUndefined();
    mocks.prisma.learningPage.findUnique.mockResolvedValueOnce(null);
    await expect(
      moveLearningPageAction(form({ pageId: "gone", direction: "up" })),
    ).resolves.toBeUndefined();
  });
});
