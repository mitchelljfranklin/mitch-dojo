import { describe, expect, it } from "vitest";

import {
  profileDetailsSchema,
  profilePasswordSchema,
  profileUpdateSchema,
} from "./auth";

describe("profileDetailsSchema", () => {
  it("accepts a trimmed display name and email", () => {
    const parsed = profileDetailsSchema.parse({
      name: "  Aiko Tanaka ",
      email: "aiko@example.com",
    });
    expect(parsed).toEqual({
      name: "Aiko Tanaka",
      email: "aiko@example.com",
    });
  });

  it("rejects a blank name or invalid email", () => {
    expect(
      profileDetailsSchema.safeParse({ name: "  ", email: "a@b.co" }).success,
    ).toBe(false);
    expect(
      profileDetailsSchema.safeParse({ name: "Aiko", email: "not-email" })
        .success,
    ).toBe(false);
  });
});

describe("profileUpdateSchema", () => {
  it("accepts a name/email save without a current password field", () => {
    const parsed = profileUpdateSchema.parse({
      name: "Aiko Tanaka",
      email: "aiko@example.com",
    });
    expect(parsed.currentPassword).toBe("");
  });

  it("keeps a supplied current password and still validates email", () => {
    const parsed = profileUpdateSchema.parse({
      name: "Aiko Tanaka",
      email: "aiko@example.com",
      currentPassword: "profile-password-1234",
    });
    expect(parsed.currentPassword).toBe("profile-password-1234");
    expect(
      profileUpdateSchema.safeParse({
        name: "Aiko Tanaka",
        email: "not-email",
        currentPassword: "profile-password-1234",
      }).success,
    ).toBe(false);
  });
});

describe("profilePasswordSchema", () => {
  it("requires a 12-character new password that matches the confirmation", () => {
    expect(
      profilePasswordSchema.safeParse({
        currentPassword: "old-password-123",
        newPassword: "short",
        confirmNewPassword: "short",
      }).success,
    ).toBe(false);
    expect(
      profilePasswordSchema.safeParse({
        currentPassword: "old-password-123",
        newPassword: "new-password-1234",
        confirmNewPassword: "different-password",
      }).success,
    ).toBe(false);
    expect(
      profilePasswordSchema.safeParse({
        currentPassword: "old-password-123",
        newPassword: "new-password-1234",
        confirmNewPassword: "new-password-1234",
      }).success,
    ).toBe(true);
  });
});
