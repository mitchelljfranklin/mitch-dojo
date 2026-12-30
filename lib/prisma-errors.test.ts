import { describe, expect, it } from "vitest";

import { Prisma } from "../prisma/generated/prisma/client";
import {
  isPrismaForeignKeyError,
  isPrismaNotFoundError,
  isPrismaUniqueError,
} from "./prisma-errors";

function knownError(code: string, message = "database error") {
  return new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion: "test",
  });
}

describe("Prisma error classification", () => {
  it("recognises not-found errors by code or message", () => {
    expect(isPrismaNotFoundError(knownError("P2025"))).toBe(true);
    expect(isPrismaNotFoundError(new Error("Record not found"))).toBe(true);
    expect(isPrismaNotFoundError(knownError("P2002"))).toBe(false);
    expect(isPrismaNotFoundError(new Error("database offline"))).toBe(false);
    expect(isPrismaNotFoundError(null)).toBe(false);
    expect(isPrismaNotFoundError(undefined)).toBe(false);
  });

  it("recognises foreign-key errors by code or message", () => {
    expect(isPrismaForeignKeyError(knownError("P2003"))).toBe(true);
    expect(
      isPrismaForeignKeyError(new Error("Foreign key constraint failed")),
    ).toBe(true);
    expect(isPrismaForeignKeyError(knownError("P2002"))).toBe(false);
    expect(isPrismaForeignKeyError(new Error("database offline"))).toBe(false);
    expect(isPrismaForeignKeyError(undefined)).toBe(false);
  });

  it("recognises unique-constraint errors by code", () => {
    expect(isPrismaUniqueError(knownError("P2002"))).toBe(true);
    expect(isPrismaUniqueError({ code: "P2002" })).toBe(true);
    expect(isPrismaUniqueError(knownError("P2025"))).toBe(false);
    expect(isPrismaUniqueError({ code: "P2003" })).toBe(false);
    expect(isPrismaUniqueError(new Error("database error"))).toBe(false);
    expect(isPrismaUniqueError(null)).toBe(false);
    expect(isPrismaUniqueError(undefined)).toBe(false);
  });
});
