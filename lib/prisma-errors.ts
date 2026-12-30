import { Prisma } from "../prisma/generated/prisma/client";

export function isPrismaNotFoundError(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025") ||
    (error instanceof Error && /not found/i.test(error.message))
  );
}

export function isPrismaForeignKeyError(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003") ||
    (error instanceof Error && /foreign key constraint/i.test(error.message))
  );
}

export function isPrismaUniqueError(error: unknown): boolean {
  return (
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002") ||
    (typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === "P2002")
  );
}
