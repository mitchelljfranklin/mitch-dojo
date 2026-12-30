import "dotenv/config";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

import { assertNoDevServer } from "./pglite-guard.mjs";
import {
  MARKER_SCHEMA_VERSION,
  TARGET_POSTGRES_MAJOR,
  formatMarkerRefusal,
  markerMismatchReason,
  readInstalledEngineVersion,
  readMarkerState,
  readPgVersion,
  writeMarker,
} from "./pglite-engine-helpers.mjs";
import {
  backupDataDir,
  findModifiedMigrations,
  shouldRefuseEmptyDatabase,
} from "./pglite-safety.mjs";

// Applies prisma/migrations/*.sql to an embedded PGlite database.
// Prisma Migrate cannot drive PGlite directly (no TCP server and the
// community adapter does not implement migrate deploy yet), so this runner
// applies the exact same SQL files with a ledger table. The migration files
// stay canonical pure-PostgreSQL DDL shared with the server mode.
//
// Usage: node scripts/migrate-pglite.mjs

const MIGRATIONS_DIR =
  process.env.PGLITE_MIGRATIONS_DIR ??
  join(process.cwd(), "prisma", "migrations");
const LEDGER_TABLE = "_mitch_dojo_migrations";

function resolveDataDir() {
  if (process.env.DATABASE_DIR) return process.env.DATABASE_DIR;
  if (process.env.DATABASE_URL?.startsWith("file:")) {
    return process.env.DATABASE_URL.slice("file:".length);
  }
  throw new Error(
    "PGlite mode requires DATABASE_DIR (or a file: DATABASE_URL) to be set.",
  );
}

function loadMigrations() {
  if (!existsSync(MIGRATIONS_DIR)) {
    throw new Error(`Migrations directory not found: ${MIGRATIONS_DIR}`);
  }
  return readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .flatMap((name) => {
      const sqlPath = join(MIGRATIONS_DIR, name, "migration.sql");
      if (!existsSync(sqlPath)) return [];
      const sql = readFileSync(sqlPath, "utf8");
      return [
        {
          name,
          sql,
          checksum: createHash("sha256").update(sql).digest("hex"),
        },
      ];
    });
}

async function ledgerTableExists(client) {
  const result = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1;`,
    [LEDGER_TABLE],
  );
  return result.rows.length > 0;
}

async function main() {
  const { PGlite } = await import("@electric-sql/pglite");

  await assertNoDevServer();

  const dataDir = resolveDataDir();

  // Defence in depth: the boot gate (scripts/pglite-engine.mjs) runs first,
  // but never let the PostgreSQL 18 engine open a PostgreSQL 17 directory -
  // it would initialise a fresh database and serve an empty app.
  const pgVersion = readPgVersion(dataDir);
  if (pgVersion && pgVersion !== String(TARGET_POSTGRES_MAJOR)) {
    throw new Error(
      `This image ships PostgreSQL ${TARGET_POSTGRES_MAJOR}, but ${dataDir} is a PostgreSQL ${pgVersion} database. ` +
        "Run the one-time engine migration (PGLITE_AUTO_MIGRATE=pg18 or node scripts/pglite-engine.mjs --migrate) first.",
    );
  }

  const installedEngine = readInstalledEngineVersion();
  const markerState = readMarkerState(dataDir);
  const marker =
    markerState.status === "present" ? markerState.marker : undefined;
  const markerUnreadable = markerState.status === "unreadable";
  if (
    markerUnreadable ||
    markerMismatchReason(marker, installedEngine) !== null
  ) {
    throw new Error(
      formatMarkerRefusal({
        dataDir,
        marker,
        markerUnreadable,
        installedEngine,
      }),
    );
  }
  const existingMarker =
    markerState.status === "present" &&
    marker !== null &&
    typeof marker === "object" &&
    !Array.isArray(marker)
      ? marker
      : null;

  const migrations = loadMigrations();

  // PGlite does not create missing parent directories itself.
  mkdirSync(dataDir, { recursive: true });
  let client = new PGlite(dataDir);

  try {
    const ledgerExists = await ledgerTableExists(client);
    const ledgerRows = ledgerExists
      ? (
          await client.query(
            `SELECT migration_name, checksum FROM ${LEDGER_TABLE};`,
          )
        ).rows
      : [];

    // Refuse to initialise an empty database on a deployment that has already
    // been seeded: the container would come up with no data and the cron
    // orphan sweep would start deleting stored files. See the 0.4 engine
    // default-database change that motivated this guard.
    const seedMarkerPath =
      process.env.SEED_MARKER_PATH ?? "/app/.storage/.seeded";
    if (
      shouldRefuseEmptyDatabase({
        seedMarkerExists: existsSync(seedMarkerPath),
        ledgerCount: ledgerRows.length,
        allowEmpty: process.env.ALLOW_EMPTY_DATABASE === "1",
      })
    ) {
      throw new Error(
        `Refusing to initialise an empty database: ${dataDir} has no migration ledger, ` +
          `but this deployment has already been seeded (${seedMarkerPath}). ` +
          "Check that DATABASE_DIR is mounted at the volume holding the existing database, " +
          "or restore a pre-upgrade backup from PGLITE_BACKUP_DIR. " +
          "If an empty database is genuinely intended, set ALLOW_EMPTY_DATABASE=1.",
      );
    }

    const recordedChecksums = new Map(
      ledgerRows.map((row) => [row.migration_name, row.checksum]),
    );
    const applied = new Set(ledgerRows.map((row) => row.migration_name));
    const pendingMigrations = migrations.filter(
      (migration) => !applied.has(migration.name),
    );

    // Snapshot only when an existing database is about to change; an ordinary
    // boot with no pending migrations must not create and rotate backups.
    if (pendingMigrations.length > 0 && pgVersion !== null) {
      await client.close();
      client = null;
      const backupPath = await backupDataDir(dataDir, {
        backupDir: process.env.PGLITE_BACKUP_DIR,
      });
      if (backupPath) {
        console.log(`Backed up database to ${backupPath}`);
      }
      client = new PGlite(dataDir);
    }

    if (pendingMigrations.length > 0) {
      await client.exec(`
        CREATE TABLE IF NOT EXISTS ${LEDGER_TABLE} (
          migration_name TEXT PRIMARY KEY,
          checksum TEXT NOT NULL,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
    }

    // Warn when an applied migration file was edited after application.
    // Never block the boot over it - but never do it either (AGENTS.md).
    const currentChecksums = new Map(
      migrations.map((migration) => [migration.name, migration.checksum]),
    );
    const modified = findModifiedMigrations(
      recordedChecksums,
      currentChecksums,
    );
    for (const migrationName of modified) {
      console.warn(
        `WARNING: migration ${migrationName} was modified after it was applied. ` +
          "Never edit an applied migration - add a new one instead.",
      );
    }

    let appliedCount = 0;
    for (const migration of pendingMigrations) {
      console.log(`Applying migration ${migration.name}...`);
      await client.transaction(async (tx) => {
        await tx.exec(migration.sql);
        await tx.query(
          `INSERT INTO ${LEDGER_TABLE} (migration_name, checksum) VALUES ($1, $2);`,
          [migration.name, migration.checksum],
        );
      });
      appliedCount++;
    }

    console.log(
      appliedCount === 0
        ? "Database is up to date - no pending migrations."
        : `Applied ${appliedCount} migration(s).`,
    );

    // Record which engine owns this directory, so the boot gate can refuse a
    // wrong-engine image instead of initialising an empty database.
    const engineInfo = await client.query(
      "select current_setting('server_version_num')::int as num",
    );
    const currentDatabase = await client.query(
      "select current_database() as d",
    );
    const postgresMajor = Math.floor(engineInfo.rows[0].num / 10000);
    const database = currentDatabase.rows[0].d;

    if (
      !existingMarker ||
      existingMarker.engine !== installedEngine ||
      existingMarker.postgresMajor !== postgresMajor ||
      existingMarker.database !== database
    ) {
      writeMarker(dataDir, {
        ...(existingMarker ?? {}),
        schemaVersion: MARKER_SCHEMA_VERSION,
        engine: installedEngine,
        postgresMajor,
        database,
        updatedAt: new Date().toISOString(),
      });
    }
  } finally {
    if (client) {
      await client.close();
    }
  }
}

main().catch((error) => {
  let dataDir = "";
  try {
    dataDir = resolveDataDir();
  } catch {
    // No data dir configured: nothing to diagnose, fall through.
  }
  const pidPath = dataDir ? join(dataDir, "postmaster.pid") : "";

  // A pid file still present after a failed startup means PGlite never opened
  // the directory: it is a stale lock from an unclean stop, or another process
  // owns the volume. The engine reports this as an opaque WASM abort
  // ("Aborted()" / "unreachable"), so name the fix instead.
  if (pidPath && existsSync(pidPath)) {
    console.error(
      [
        "",
        `PGlite could not start: ${pidPath} is present.`,
        "It is left behind after an unclean stop (power loss, docker kill, OOM) or when",
        "another process still has this volume mounted. Stop every container using the",
        "volume (docker ps -a --filter volume=<volume>), then remove the file:",
        "  docker run --rm -v <volume>:/v alpine:3 rm -f /v/postmaster.pid",
        "",
      ].join("\n"),
    );
  }

  console.error("PGlite migration failed:", error);
  process.exit(1);
});
