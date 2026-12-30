import { describe, expect, it } from "vitest";

import { learnerChangePasswordSchema } from "./learner-auth";

describe("learnerChangePasswordSchema", () => {
  it("treats a missing current password as empty for first-password setup", () => {
    for (const currentPassword of [null, undefined]) {
      const result = learnerChangePasswordSchema.safeParse({
        currentPassword,
        newPassword: "first-password-1234",
        confirmPassword: "first-password-1234",
      });

      expect(result.success).toBe(true);
      if (result.success) expect(result.data.currentPassword).toBe("");
    }
  });

  it("preserves a supplied current password", () => {
    const result = learnerChangePasswordSchema.safeParse({
      currentPassword: "current-password-1234",
      newPassword: "next-password-1234",
      confirmPassword: "next-password-1234",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currentPassword).toBe("current-password-1234");
    }
  });
});
