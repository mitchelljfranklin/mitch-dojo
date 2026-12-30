import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";

// Dump, restore and verification each run in a child process with a WASM
// PostgreSQL build; a migration takes a few seconds.
vi.setConfig({ testTimeout: 180_000 });

// The legacy dump tool (tools 0.3.x) resolves its WASM asset with a
// Windows-only path bug, so this suite runs on Linux (CI) and in the
// container. Windows developers run the unit tests; CI covers the migration.
const onWindows = process.platform === "win32";

const repoRoot = resolve(".");
const engineScript = join(repoRoot, "scripts", "pglite-engine.mjs");
const workerScript = join(repoRoot, "scripts", "pglite-migration-worker.mjs");

const workDirs: string[] = [];

function makeWorkDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "pglite-migration-"));
  workDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of workDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const SOURCE_SQL = `
  create table _mitch_dojo_migrations (
    migration_name text primary key,
    checksum text not null,
    applied_at timestamptz not null default now()
  );
  insert into _mitch_dojo_migrations (migration_name, checksum)
  select 'migration_' || value, 'checksum_' || value
  from generate_series(1, 37) as value;

  create table students (
    id text primary key,
    first_name text not null,
    last_name text not null
  );
  insert into students values
    ('s1', 'Aiko', 'Tanaka'),
    ('s2', 'Mei', 'Watanabe'),
    ('s3', 'Rowan', 'Ellis');

  create table attendance (
    id text primary key,
    student_id text not null references students(id),
    status text not null
  );
  insert into attendance values
    ('a1', 's1', 'PRESENT'),
    ('a2', 's1', 'LATE'),
    ('a3', 's2', 'PRESENT'),
    ('a4', 's2', 'ABSENT'),
    ('a5', 's3', 'PRESENT');

  create sequence attendance_seq start 1;
  select setval('attendance_seq', 42);
`;

async function createSource(dataDir: string, database?: string) {
  const { PGlite } = await import("pglite-legacy");
  const db = new PGlite(dataDir, database ? { database } : undefined);
  await db.exec(SOURCE_SQL);
  await db.close();
}

function runEngine(args: string[], env: Record<string, string>) {
  return spawnSync(process.execPath, [engineScript, ...args], {
    encoding: "utf8",
    cwd: repoRoot,
    env: {
      ...process.env,
      DATABASE_PROVIDER: "pglite",
      PGLITE_SKIP_DISK_CHECK: "1",
      ...env,
    },
    maxBuffer: 32 * 1024 * 1024,
  });
}

function runWorker(args: string[]) {
  const result = spawnSync(process.execPath, [workerScript, ...args], {
    encoding: "utf8",
    cwd: repoRoot,
    maxBuffer: 32 * 1024 * 1024,
  });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}

function makeCase(database?: string) {
  const root = makeWorkDir();
  const dataDir = join(root, "pglite");
  const backupDir = join(root, "backups");
  const stateDir = join(root, "state");
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(stateDir, { recursive: true });
  return { root, dataDir, backupDir, stateDir, database };
}

describe("pglite engine gate failure retry", () => {
  it("lets --migrate retry past a failure marker without the env var", () => {
    const context = makeCase();
    writeFileSync(join(context.dataDir, "PG_VERSION"), "18\n", "utf8");
    const failurePath = join(context.stateDir, ".pglite-migration-failed.json");
    writeFileSync(
      failurePath,
      JSON.stringify({
        at: "2026-12-05T00:00:00.000Z",
        error: "injected failure",
        backupPath: "/backups/snapshot",
      }),
      "utf8",
    );
    const env = {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
    };

    const blocked = runEngine(["--gate"], env);
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain("staying down");
    expect(existsSync(failurePath)).toBe(true);

    const retried = runEngine(["--migrate"], env);
    expect(retried.status, retried.stderr).toBe(0);
    expect(existsSync(failurePath)).toBe(false);
  });
});

describe("pglite engine gate marker refusal", () => {
  it("reports and refuses a marker from an incompatible engine", () => {
    const context = makeCase();
    writeFileSync(join(context.dataDir, "PG_VERSION"), "18\n", "utf8");
    writeFileSync(
      join(context.dataDir, ".mitch-dojo-db.json"),
      JSON.stringify({
        schemaVersion: 1,
        engine: "0.4.6",
        postgresMajor: 18,
      }),
      "utf8",
    );
    const env = {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
    };

    const check = runEngine(["--check"], env);
    expect(check.status, check.stderr).toBe(0);
    expect(JSON.parse(check.stdout).plan).toBe("refuse-marker");

    const gate = runEngine(["--gate"], env);
    expect(gate.status).toBe(1);
    expect(gate.stderr).toContain("engine marker");
    expect(gate.stderr).toContain("PGlite 0.4.6");
  });

  it("refuses an unreadable marker", () => {
    const context = makeCase();
    writeFileSync(join(context.dataDir, "PG_VERSION"), "18\n", "utf8");
    writeFileSync(
      join(context.dataDir, ".mitch-dojo-db.json"),
      "{not json",
      "utf8",
    );

    const result = runEngine(["--gate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unreadable");
  });
});

describe.skipIf(onWindows)("pglite engine migration", () => {
  it("migrates a 0.3-style database (template1) to PostgreSQL 18", async () => {
    const context = makeCase("template1");
    await createSource(context.dataDir, "template1");

    const result = runEngine(["--gate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
      PGLITE_AUTO_MIGRATE: "pg18",
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("Migration complete");

    const marker = JSON.parse(
      readFileSync(join(context.dataDir, ".mitch-dojo-db.json"), "utf8"),
    );
    expect(marker.postgresMajor).toBe(18);
    expect(marker.sourceDatabase).toBe("template1");
    expect(marker.tables).toBe(3);

    const counts = runWorker(["counts", "target", context.dataDir, "postgres"]);
    expect(counts.pgMajor).toBe(18);
    expect(counts.ledger).toBe(37);
    const students = counts.tables.find(
      (table: { name: string }) => table.name === "students",
    );
    const attendance = counts.tables.find(
      (table: { name: string }) => table.name === "attendance",
    );
    expect(students.rows).toBe(3);
    expect(attendance.rows).toBe(5);
    expect(
      counts.sequences.find(
        (sequence: { name: string }) => sequence.name === "attendance_seq",
      ).lastValue,
    ).toBe("42");

    const backups = readdirSync(context.backupDir).filter((name) =>
      name.startsWith("pglite-backup-"),
    );
    expect(backups).toHaveLength(1);
    expect(
      readFileSync(
        join(context.backupDir, backups[0]!, "PG_VERSION"),
        "utf8",
      ).trim(),
    ).toBe("17");
  });

  it("migrates a 0.4-style database (postgres) to PostgreSQL 18", async () => {
    const context = makeCase();
    await createSource(context.dataDir);

    const result = runEngine(["--gate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
      PGLITE_AUTO_MIGRATE: "pg18",
    });

    expect(result.status, result.stderr).toBe(0);
    const marker = JSON.parse(
      readFileSync(join(context.dataDir, ".mitch-dojo-db.json"), "utf8"),
    );
    expect(marker.postgresMajor).toBe(18);
    expect(marker.sourceDatabase).toBe("postgres");
  });

  it("stays down without the migration opt-in and explains the fix", async () => {
    const context = makeCase("template1");
    await createSource(context.dataDir, "template1");

    const result = runEngine(["--gate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("PGLITE_AUTO_MIGRATE: pg18");
    expect(result.stderr).toContain("PostgreSQL 17");
    // The database was not touched.
    expect(
      readFileSync(join(context.dataDir, "PG_VERSION"), "utf8").trim(),
    ).toBe("17");
  });

  it("records a failure and refuses to retry until told to", async () => {
    const context = makeCase("template1");
    await createSource(context.dataDir, "template1");
    writeFileSync(
      join(context.stateDir, ".pglite-migration-failed.json"),
      JSON.stringify({
        at: "2026-12-05T00:00:00.000Z",
        error: "injected failure",
        backupPath: "/backups/snapshot",
      }),
      "utf8",
    );

    const blocked = runEngine(["--gate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
      PGLITE_AUTO_MIGRATE: "pg18",
    });
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain("staying down");
    expect(blocked.stderr).toContain("PGLITE_MIGRATE_RETRY=1");
    expect(
      readFileSync(join(context.dataDir, "PG_VERSION"), "utf8").trim(),
    ).toBe("17");

    const retried = runEngine(["--gate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
      PGLITE_AUTO_MIGRATE: "pg18",
      PGLITE_MIGRATE_RETRY: "1",
    });
    expect(retried.status, retried.stderr).toBe(0);
    expect(
      existsSync(join(context.stateDir, ".pglite-migration-failed.json")),
    ).toBe(false);
    expect(
      readFileSync(join(context.dataDir, "PG_VERSION"), "utf8").trim(),
    ).toBe("18");
  });

  it("retries a failed migration when --migrate is passed explicitly", async () => {
    const context = makeCase("template1");
    await createSource(context.dataDir, "template1");
    const failurePath = join(context.stateDir, ".pglite-migration-failed.json");
    writeFileSync(
      failurePath,
      JSON.stringify({
        at: "2026-12-05T00:00:00.000Z",
        error: "injected failure",
        backupPath: "/backups/snapshot",
      }),
      "utf8",
    );

    const result = runEngine(["--migrate"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("Migration complete");
    expect(existsSync(failurePath)).toBe(false);
    expect(
      readFileSync(join(context.dataDir, "PG_VERSION"), "utf8").trim(),
    ).toBe("18");
  });

  it("reports the state without changing anything (--check)", async () => {
    const context = makeCase("template1");
    await createSource(context.dataDir, "template1");

    const result = runEngine(["--check"], {
      DATABASE_DIR: context.dataDir,
      PGLITE_BACKUP_DIR: context.backupDir,
      PGLITE_STATE_DIR: context.stateDir,
    });

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.pgVersion).toBe("17");
    expect(report.plan).toBe("refuse-legacy");
    expect(report.installed.targetPostgresMajor).toBe(18);
    expect(
      readFileSync(join(context.dataDir, "PG_VERSION"), "utf8").trim(),
    ).toBe("17");
  });
});
