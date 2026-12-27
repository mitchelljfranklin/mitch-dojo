import { describe, expect, it } from "vitest";

import { sessionNotesSchema } from "@/lib/schemas/attendance";

describe("session notes schema", () => {
  it("trims notes and rejects overly long input", () => {
    expect(sessionNotesSchema.parse("  Focus on katas  ")).toBe(
      "Focus on katas",
    );
    expect(sessionNotesSchema.safeParse("a".repeat(1001)).success).toBe(false);
    expect(sessionNotesSchema.safeParse("a".repeat(1000)).success).toBe(true);
  });
});
