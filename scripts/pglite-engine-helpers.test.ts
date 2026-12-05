import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  TARGET_POSTGRES_MAJOR,
  formatFailure,
  gateInstructions,
  parseAutoMigrate,
  planStartup,
  readMarker,
  readPgVersion,
  writeMarker,
} from "../scripts/pglite-engine-helpers.mjs";

let workDir: string;

beforeAll(() => {
  workDir = mkdtempSync(join(tmpdir(), "pglite-engine-"));
});

afterAll(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe("parseAutoMigrate", () => {
  it("accepts the explicit target spellings", () => {
    expect(parseAutoMigrate("pg18")).toBe("pg18");
    expect(parseAutoMigrate(" PG18 ")).toBe("pg18");
    expect(parseAutoMigrate("18")).toBe("pg18");
    expect(parseAutoMigrate("0.5")).toBe("pg18");
  });

  it("refuses booleans and unknown targets", () => {
    expect(parseAutoMigrate("true")).toBeNull();
    expect(parseAutoMigrate("pg19")).toBeNull();
    expect(parseAutoMigrate("")).toBeNull();
    expect(parseAutoMigrate(undefined)).toBeNull();
  });
});

describe("planStartup", () => {
  const targetMarker = { engine: "0.5.17", postgresMajor: 18 };

  it("allows a first run with no database yet", () => {
    expect(
      planStartup({ marker: null, pgVersion: null, autoMigrate: null }),
    ).toBe("fresh");
  });

  it("allows the target engine, with or without a marker", () => {
    expect(
      planStartup({
        marker: targetMarker,
        pgVersion: String(TARGET_POSTGRES_MAJOR),
        autoMigrate: null,
      }),
    ).toBe("ok");
    expect(
      planStartup({
        marker: null,
        pgVersion: String(TARGET_POSTGRES_MAJOR),
        autoMigrate: null,
      }),
    ).toBe("ok");
  });

  it("refuses a legacy database until the migration is authorised", () => {
    expect(
      planStartup({ marker: null, pgVersion: "17", autoMigrate: null }),
    ).toBe("refuse-legacy");
  });

  it("migrates a legacy database when pg18 is authorised", () => {
    expect(
      planStartup({ marker: null, pgVersion: "17", autoMigrate: "pg18" }),
    ).toBe("migrate");
  });

  it("refuses a database from a newer PostgreSQL", () => {
    expect(
      planStartup({
        marker: null,
        pgVersion: String(TARGET_POSTGRES_MAJOR + 1),
        autoMigrate: "pg18",
      }),
    ).toBe("refuse-newer");
  });
});

describe("marker and version files", () => {
  it("round-trips the engine marker", () => {
    const dir = join(workDir, "marker");
    rmSync(dir, { recursive: true, force: true });
    const marker = {
      schemaVersion: 1,
      engine: "0.5.17",
      postgresMajor: 18,
      database: "postgres",
    };
    // writeMarker creates the file; the directory must exist on disk.
    mkdirSync(dir, { recursive: true });
    writeMarker(dir, marker);
    expect(readMarker(dir)).toEqual(marker);
  });

  it("reads PG_VERSION and returns null when absent", () => {
    const dir = join(workDir, "version");
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    expect(readPgVersion(dir)).toBeNull();
    writeFileSync(join(dir, "PG_VERSION"), "17\n", "utf8");
    expect(readPgVersion(dir)).toBe("17");
  });

  it("treats a corrupt marker as absent", () => {
    const dir = join(workDir, "corrupt");
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, ".mitch-dojo-db.json"), "{not json", "utf8");
    expect(readMarker(dir)).toBeNull();
  });
});

describe("operator messages", () => {
  it("names the authorised migration variable", () => {
    const text = gateInstructions({
      dataDir: "/app/.data/pglite",
      backupDir: "/app/.data/backups",
    });
    expect(text).toContain("PGLITE_AUTO_MIGRATE: pg18");
    expect(text).toContain("/app/.data/pglite");
    expect(text).toContain("/app/.data/backups");
  });

  it("explains how to retry a recorded failure", () => {
    const text = formatFailure({
      at: "2026-12-05T00:00:00.000Z",
      error: "disk full",
      backupPath: "/backups/pglite-backup-x",
    });
    expect(text).toContain("disk full");
    expect(text).toContain("PGLITE_MIGRATE_RETRY=1");
    expect(text).toContain("/backups/pglite-backup-x");
  });
});
