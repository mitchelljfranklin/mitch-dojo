import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 180_000 });

const ROOT = resolve(import.meta.dirname, "..");
const MIGRATE_SCRIPT = join(ROOT, "scripts", "migrate-pglite.mjs");
const workDirs: string[] = [];
let guardHealthUrl = "";

function getClosedPortUrl(): Promise<string> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => {
        if (error) reject(error);
        else resolvePort(`http://127.0.0.1:${port}/api/health`);
      });
    });
  });
}

beforeAll(async () => {
  guardHealthUrl = await getClosedPortUrl();
});

afterAll(() => {
  for (const dir of workDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeWorkDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "migrate-pglite-"));
  workDirs.push(dir);
  return dir;
}

function writeMigration(
  migrationsDir: string,
  name: string,
  sql: string,
): void {
  const dir = join(migrationsDir, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "migration.sql"), sql, "utf8");
}

function runMigrate(env: Record<string, string>) {
  return spawnSync(process.execPath, [MIGRATE_SCRIPT], {
    encoding: "utf8",
    cwd: ROOT,
    maxBuffer: 32 * 1024 * 1024,
    env: {
      ...process.env,
      DATABASE_PROVIDER: "pglite",
      PGLITE_GUARD_HEALTH_URL: guardHealthUrl,
      ...env,
    },
  });
}

function backupNames(backupDir: string): string[] {
  if (!existsSync(backupDir)) return [];
  return readdirSync(backupDir)
    .filter((name) => name.startsWith("pglite-backup-"))
    .sort();
}

describe("migrate-pglite backups", () => {
  it("snapshots only when an existing database has pending migrations", () => {
    const root = makeWorkDir();
    const dataDir = join(root, "pglite");
    const backupDir = join(root, "backups");
    const migrationsDir = join(root, "migrations");
    writeMigration(
      migrationsDir,
      "001_init",
      "CREATE TABLE sample (id text primary key);",
    );

    const env = {
      DATABASE_DIR: dataDir,
      PGLITE_BACKUP_DIR: backupDir,
      PGLITE_MIGRATIONS_DIR: migrationsDir,
      SEED_MARKER_PATH: join(root, "not-seeded"),
    };

    const first = runMigrate(env);
    expect(first.status, first.stderr).toBe(0);
    expect(first.stdout).toContain("Applied 1 migration(s).");
    expect(backupNames(backupDir)).toHaveLength(0);

    const second = runMigrate(env);
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain("no pending migrations");
    expect(second.stdout).not.toContain("Backed up database");
    expect(backupNames(backupDir)).toHaveLength(0);

    writeMigration(
      migrationsDir,
      "002_extra",
      "CREATE TABLE extra (id integer);",
    );

    const third = runMigrate(env);
    expect(third.status, third.stderr).toBe(0);
    expect(third.stdout).toContain("Backed up database");
    expect(third.stdout).toContain("Applied 1 migration(s).");
    expect(backupNames(backupDir)).toHaveLength(1);
    expect(backupNames(backupDir)[0]).toContain("pglite-backup-");

    const fourth = runMigrate(env);
    expect(fourth.status, fourth.stderr).toBe(0);
    expect(fourth.stdout).not.toContain("Backed up database");
    expect(backupNames(backupDir)).toHaveLength(1);
  });
});

describe("migrate-pglite engine marker", () => {
  it("refuses an incompatible marker before opening the directory", () => {
    const root = makeWorkDir();
    const dataDir = join(root, "pglite");
    const migrationsDir = join(root, "migrations");
    mkdirSync(dataDir, { recursive: true });
    writeMigration(
      migrationsDir,
      "001_init",
      "CREATE TABLE sample (id text primary key);",
    );
    writeFileSync(join(dataDir, "PG_VERSION"), "18\n", "utf8");
    const markerPath = join(dataDir, ".mitch-dojo-db.json");
    const marker = JSON.stringify(
      {
        schemaVersion: 1,
        engine: "0.4.6",
        postgresMajor: 18,
        database: "postgres",
      },
      null,
      2,
    );
    writeFileSync(markerPath, `${marker}\n`, "utf8");

    const result = runMigrate({
      DATABASE_DIR: dataDir,
      PGLITE_MIGRATIONS_DIR: migrationsDir,
      SEED_MARKER_PATH: join(root, "not-seeded"),
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("engine marker");
    expect(result.stderr).toContain("0.4.6");
    expect(readdirSync(dataDir).sort()).toEqual([
      ".mitch-dojo-db.json",
      "PG_VERSION",
    ]);
    expect(readFileSync(markerPath, "utf8")).toBe(`${marker}\n`);
  });

  it("refuses an unreadable marker before opening the directory", () => {
    const root = makeWorkDir();
    const dataDir = join(root, "pglite");
    const migrationsDir = join(root, "migrations");
    mkdirSync(dataDir, { recursive: true });
    writeMigration(
      migrationsDir,
      "001_init",
      "CREATE TABLE sample (id text primary key);",
    );
    writeFileSync(join(dataDir, "PG_VERSION"), "18\n", "utf8");
    writeFileSync(join(dataDir, ".mitch-dojo-db.json"), "{not json", "utf8");

    const result = runMigrate({
      DATABASE_DIR: dataDir,
      PGLITE_MIGRATIONS_DIR: migrationsDir,
      SEED_MARKER_PATH: join(root, "not-seeded"),
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unreadable");
    expect(readdirSync(dataDir).sort()).toEqual([
      ".mitch-dojo-db.json",
      "PG_VERSION",
    ]);
  });
});
