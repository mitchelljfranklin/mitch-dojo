import { z } from "zod";

export const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.email("Enter a valid email address"),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(12, "Use at least 12 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const profileNameSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
});

export const profileDetailsSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  email: z.email("Enter a valid email address"),
});

// Profile save including the current password used only when the sign-in
// email changes (a name-only save never asks for it). The action enforces
// the password requirement when the email differs from the stored address.
export const profileUpdateSchema = profileDetailsSchema.extend({
  currentPassword: z.string().optional().default(""),
});

export const profilePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(12, "New password must be at least 12 characters"),
    confirmNewPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Passwords do not match",
    path: ["confirmNewPassword"],
  });

export const userCreateSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(12, "Use at least 12 characters"),
  roleId: z.string().min(1, "Role is required"),
});

export const userIdSchema = z.object({
  userId: z.string().trim().min(1).max(64),
});

export const changeUserRoleSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  roleId: z.string().trim().min(1).max(64),
});

export const toggleUserSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  disabled: z.enum(["true", "false"]),
});

export const resetUserPasswordSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  password: z
    .string()
    .min(12, "Use at least 12 characters")
    .max(200, "Password is too long"),
});

export const setupAdminSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.email("Enter a valid email address"),
  password: z.string().min(12, "Use at least 12 characters"),
});

export type CredentialsInput = z.infer<typeof credentialsSchema>;
export type SetupAdminInput = z.infer<typeof setupAdminSchema>;
