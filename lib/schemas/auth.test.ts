import { describe, expect, it } from "vitest";

import {
  changeUserRoleSchema,
  resetUserPasswordSchema,
  toggleUserSchema,
  userIdSchema,
} from "./auth";

describe("user action schemas", () => {
  it("validates userId bounds", () => {
    expect(userIdSchema.safeParse({ userId: "" }).success).toBe(false);
    expect(userIdSchema.safeParse({ userId: "x".repeat(65) }).success).toBe(
      false,
    );
    expect(userIdSchema.safeParse({ userId: " user_1 " }).data).toEqual({
      userId: "user_1",
    });
  });

  it("requires a valid toggle value and role ids", () => {
    expect(
      toggleUserSchema.safeParse({ userId: "u1", disabled: "true" }).success,
    ).toBe(true);
    expect(
      toggleUserSchema.safeParse({ userId: "u1", disabled: "maybe" }).success,
    ).toBe(false);
    expect(
      changeUserRoleSchema.safeParse({ userId: "u1", roleId: "" }).success,
    ).toBe(false);
  });

  it("enforces password length bounds for resets", () => {
    expect(
      resetUserPasswordSchema.safeParse({
        userId: "u1",
        password: "short",
      }).success,
    ).toBe(false);
    expect(
      resetUserPasswordSchema.safeParse({
        userId: "u1",
        password: "12-characters",
      }).success,
    ).toBe(true);
    expect(
      resetUserPasswordSchema.safeParse({
        userId: "u1",
        password: "x".repeat(201),
      }).success,
    ).toBe(false);
  });
});
