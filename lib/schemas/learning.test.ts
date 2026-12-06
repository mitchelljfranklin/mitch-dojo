import { describe, expect, it } from "vitest";

import { learningPageCreateSchema, learningPageUpdateSchema } from "./learning";

describe("learningPageUpdateSchema", () => {
  it("accepts a group page whose disabled slug input is absent", () => {
    const result = learningPageUpdateSchema.safeParse({
      title: "Your Journey",
      menuLabel: null,
      slug: null,
      summary: null,
      bodyMarkdown: null,
      kind: "GROUP",
      parentId: null,
      sortOrder: "1",
      showInMenu: true,
      rules: null,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.slug).toBe("");
    expect(result.data.menuLabel).toBeNull();
    expect(result.data.summary).toBeNull();
    expect(result.data.bodyMarkdown).toBe("");
    expect(result.data.parentId).toBeNull();
    expect(result.data.rules).toBe("[]");
  });

  it("keeps a content slug and rejects unsafe characters", () => {
    const valid = learningPageUpdateSchema.safeParse({
      title: "White belt",
      menuLabel: "",
      slug: "white-belt",
      summary: "",
      bodyMarkdown: "# White belt",
      kind: "CONTENT",
      parentId: "",
      sortOrder: "0",
      showInMenu: true,
      rules: "[]",
    });
    expect(valid.success).toBe(true);

    const invalid = learningPageUpdateSchema.safeParse({
      title: "White belt",
      menuLabel: "",
      slug: "White Belt!",
      summary: "",
      bodyMarkdown: "",
      kind: "CONTENT",
      parentId: "",
      sortOrder: "0",
      showInMenu: true,
      rules: "[]",
    });
    expect(invalid.success).toBe(false);
  });
});

describe("learningPageCreateSchema", () => {
  it("defaults the kind and treats a missing parent as top level", () => {
    const result = learningPageCreateSchema.safeParse({
      title: "New page",
      kind: undefined,
      parentId: null,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.kind).toBe("CONTENT");
    expect(result.data.parentId).toBeNull();
  });

  it("accepts the schedule kind", () => {
    const result = learningPageCreateSchema.safeParse({
      title: "Schedule",
      kind: "SCHEDULE",
      parentId: "",
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.kind).toBe("SCHEDULE");
  });
});
