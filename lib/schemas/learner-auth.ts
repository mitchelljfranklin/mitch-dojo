import { z } from "zod";

import { LEARNER_PASSWORD_MIN_LENGTH } from "@/lib/db/learners";
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH } from "@/lib/schemas/limits";

const email = z
  .email("Enter a valid email address")
  .max(EMAIL_MAX_LENGTH)
  .transform((value) => value.trim().toLowerCase());

export const learnerLoginSchema = z.object({
  email,
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH, "Password is too long"),
});

export const learnerMagicTokenSchema = z.object({
  token: z.string().min(20).max(200),
});

export const learnerInviteAcceptSchema = z
  .object({
    name: z.string().trim().max(120).optional().default(""),
    password: z
      .string()
      .min(
        LEARNER_PASSWORD_MIN_LENGTH,
        `Use at least ${LEARNER_PASSWORD_MIN_LENGTH} characters`,
      )
      .max(PASSWORD_MAX_LENGTH, "Password is too long"),
    confirmPassword: z
      .string()
      .max(PASSWORD_MAX_LENGTH, "Password is too long"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const learnerForgotPasswordSchema = z.object({
  email,
});

export const learnerResetPasswordSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: z
      .string()
      .min(
        LEARNER_PASSWORD_MIN_LENGTH,
        `Use at least ${LEARNER_PASSWORD_MIN_LENGTH} characters`,
      )
      .max(PASSWORD_MAX_LENGTH, "Password is too long"),
    confirmPassword: z
      .string()
      .max(PASSWORD_MAX_LENGTH, "Password is too long"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const learnerChangePasswordSchema = z
  .object({
    // Empty for SSO-only accounts that are setting their first password.
    currentPassword: z.preprocess(
      (value) => (value === null || value === undefined ? "" : value),
      z.string().max(PASSWORD_MAX_LENGTH, "Password is too long"),
    ),
    newPassword: z
      .string()
      .min(
        LEARNER_PASSWORD_MIN_LENGTH,
        `Use at least ${LEARNER_PASSWORD_MIN_LENGTH} characters`,
      )
      .max(PASSWORD_MAX_LENGTH, "Password is too long"),
    confirmPassword: z
      .string()
      .max(PASSWORD_MAX_LENGTH, "Password is too long"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
