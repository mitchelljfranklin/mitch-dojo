import { z } from "zod";

import { LEARNER_PASSWORD_MIN_LENGTH } from "@/lib/db/learners";

const email = z
  .email("Enter a valid email address")
  .transform((value) => value.trim().toLowerCase());

export const learnerLoginSchema = z.object({
  email,
  password: z.string().min(1),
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
      ),
    confirmPassword: z.string(),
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
      ),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const learnerChangePasswordSchema = z
  .object({
    // Empty for SSO-only accounts that are setting their first password.
    currentPassword: z.string().optional().default(""),
    newPassword: z
      .string()
      .min(
        LEARNER_PASSWORD_MIN_LENGTH,
        `Use at least ${LEARNER_PASSWORD_MIN_LENGTH} characters`,
      ),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
