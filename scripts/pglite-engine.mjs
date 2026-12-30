// One-time migration of the embedded PGlite database from PostgreSQL 17
// (PGlite 0.3/0.4) to PostgreSQL 18 (PGlite 0.5), and the boot gate that
// makes the wrong-engine boot impossible.
//
// The data directory cannot be read across a PostgreSQL major version, and
// PGlite 0.4 also moved the application database from `template1` to
// `postgres`. A logical dump/restore is the supported upgrade path:
//
//   1. snapshot the data directory
//   2. copy it to a staging directory (the original is never opened)
//   3. read it with the legacy engine (0.4.6) and pg_dump it (tools 0.3.5)
//   4. restore into a fresh 0.5.17 database and verify every table
//   5. write an engine marker and swap the verified database into place
//
// Each engine step runs in its own child process (pglite-migration-worker.mjs)
// so the two PGlite builds never share a process. Any failure records a
// failure marker and the container stays down; the source is untouched.
//
// Usage (the entrypoint uses --gate):
//   node scripts/pglite-engine.mjs --gate      # gate + migrate when authorised
//   node scripts/pglite-engine.mjs --migrate   # force the migration (explicit retry)
//   node scripts/pglite-engine.mjs --check     # report state, change nothing
//
// Environment:
//   PGLITE_AUTO_MIGRATE=pg18   authorise the one-time migration on boot
//   PGLITE_MIGRATE_RETRY=1     retry after a recorded failure
//   PGLITE_STATE_DIR           where the failure marker lives (default /app/.storage)

import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  statfsSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  FAILURE_FILE,
  MARKER_FILE,
  MARKER_SCHEMA_VERSION,
  TARGET_POSTGRES_MAJOR,
  formatFailure,
  formatMarkerRefusal,
  gateInstructions,
  parseAutoMigrate,
  planStartup,
  readInstalledEngineVersion,
  readMarkerState,
  readPgVersion,
  writeMarker,
} from "./pglite-engine-helpers.mjs";
import { backupDataDir } from "./pglite-safety.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(scriptDir, "..");
const workerPath = join(scriptDir, "pglite-migration-worker.mjs");

function engineVersion(packageName) {
  const packageJson = resolve(
    appRoot,
    "node_modules",
    packageName,
    "package.json",
  );
  return JSON.parse(readFileSync(packageJson, "utf8")).version;
}

function resolveDataDir() {
  if (process.env.DATABASE_DIR) return process.env.DATABASE_DIR;
  if (process.env.DATABASE_URL?.startsWith("file:")) {
    return process.env.DATABASE_URL.slice("file:".length);
  }
  throw new Error("PGlite mode requires DATABASE_DIR to be set.");
}

function stateDir() {
  return process.env.PGLITE_STATE_DIR ?? "/app/.storage";
}

function failurePath() {
  return join(stateDir(), FAILURE_FILE);
}

function readFailure() {
  const path = failurePath();
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { error: "unreadable failure marker" };
  }
}

function writeFailure(entry) {
  mkdirSync(stateDir(), { recursive: true });
  writeFileSync(failurePath(), `${JSON.stringify(entry, null, 2)}\n`, "utf8");
}

function clearFailure() {
  rmSync(failurePath(), { force: true });
}

function runWorker(args, label) {
  const result = spawnSync(process.execPath, [workerPath, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    cwd: appRoot,
  });

  let payload = null;
  try {
    payload = JSON.parse(result.stdout.trim() || "null");
  } catch {
    payload = null;
  }

  if (result.status !== 0 || !payload?.ok) {
    const detail =
      payload?.error ??
      result.stderr?.trim() ??
      result.stdout?.trim() ??
      `worker exited ${result.status}`;
    throw new Error(`${label}: ${detail}`);
  }
  return payload;
}

function directorySize(directory) {
  let total = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".mitch-dojo-migration-")) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) total += directorySize(path);
    else if (entry.isFile()) total += statSync(path).size;
  }
  return total;
}

function clearStaleStaging(directory) {
  for (const entry of readdirSync(directory)) {
    if (entry.startsWith(".mitch-dojo-migration-")) {
      rmSync(join(directory, entry), { recursive: true, force: true });
    }
  }
}

function copyDirectoryContents(source, destination, skip) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (entry.name === skip) continue;
    cpSync(join(source, entry.name), join(destination, entry.name), {
      recursive: true,
      dereference: true,
    });
  }
}

function assertEqualCollection(label, source, target) {
  const sourceJson = JSON.stringify(source);
  const targetJson = JSON.stringify(target);
  if (sourceJson !== targetJson) {
    throw new Error(`Verification failed: ${label} differ after restore.`);
  }
}

function verifyMigration(source, target) {
  assertEqualCollection(
    "table names",
    source.tables.map((table) => table.name),
    target.tables.map((table) => table.name),
  );
  assertEqualCollection("row counts", source.tables, target.tables);
  assertEqualCollection("sequence values", source.sequences, target.sequences);
  if (source.ledger !== target.ledger) {
    throw new Error(
      `Verification failed: migration ledger has ${source.ledger} rows in the source and ${target.ledger} in the restore.`,
    );
  }
}

function stamp() {
  return new Date().toISOString().replaceAll(":", "-").replaceAll(".", "-");
}

async function performMigration(dataDir, context) {
  const backupDir = process.env.PGLITE_BACKUP_DIR ?? `${dataDir}-backups`;
  const sourceSize = directorySize(dataDir);

  if (process.env.PGLITE_SKIP_DISK_CHECK !== "1") {
    const stats = statfsSync(dataDir);
    const free = stats.bavail * stats.bsize;
    const required = Math.ceil(sourceSize * 2.2) + 50 * 1024 * 1024;
    if (free < required) {
      throw new Error(
        `Not enough free space for the migration: need about ${Math.ceil(required / 1024 / 1024)} MB, have ${Math.floor(free / 1024 / 1024)} MB.`,
      );
    }
  }

  clearStaleStaging(dataDir);

  const backupPath = await backupDataDir(dataDir, { backupDir });
  context.backupPath = backupPath;

  const stage = join(dataDir, `.mitch-dojo-migration-${stamp()}`);
  const sourceDir = join(stage, "source");
  const targetDir = join(stage, "target");
  const dumpPath = join(stage, "dump.sql");

  console.log(`Migrating PGlite data at ${dataDir}`);
  if (backupPath) console.log(`Pre-migration snapshot: ${backupPath}`);

  copyDirectoryContents(dataDir, sourceDir, basename(stage));

  const source = runWorker(["probe", "legacy", sourceDir], "source probe");
  if (source.ledger === 0 || source.tables.length === 0) {
    throw new Error(
      `No Mitch-Dojo database found in ${dataDir} (source database "${source.database}" has no migration ledger). Check DATABASE_DIR and that the volume contains the existing database.`,
    );
  }
  console.log(
    `Source: PostgreSQL ${source.pgMajor} (${source.database}), ${source.tables.length} tables, ${source.ledger} migrations`,
  );

  const dumped = runWorker(
    ["dump", sourceDir, source.database, dumpPath],
    "dump",
  );
  if (!dumped.bytes) throw new Error("pg_dump produced an empty file.");
  console.log(`Dumped ${dumped.bytes} bytes`);

  mkdirSync(targetDir, { recursive: true });
  runWorker(["restore", targetDir, dumpPath], "restore");
  console.log("Restored into PostgreSQL 18");

  const sourceCounts = runWorker(
    ["counts", "legacy", sourceDir, source.database],
    "source verification",
  );
  const targetCounts = runWorker(
    ["counts", "target", targetDir],
    "target verification",
  );
  verifyMigration(sourceCounts, targetCounts);
  console.log(
    `Verified ${targetCounts.tables.length} tables, ${targetCounts.ledger} migrations`,
  );

  writeMarker(targetDir, {
    schemaVersion: MARKER_SCHEMA_VERSION,
    engine: engineVersion("@electric-sql/pglite"),
    postgresMajor: targetCounts.pgMajor,
    database: targetCounts.database,
    sourceEngine: engineVersion("pglite-legacy"),
    sourceDatabase: source.database,
    sourcePostgresMajor: source.pgMajor,
    migratedAt: new Date().toISOString(),
    tables: targetCounts.tables.length,
  });

  const previousDir = join(stage, "previous");
  mkdirSync(previousDir, { recursive: true });
  for (const entry of readdirSync(dataDir)) {
    if (entry === basename(stage)) continue;
    renameSync(join(dataDir, entry), join(previousDir, entry));
  }
  for (const entry of readdirSync(targetDir)) {
    renameSync(join(targetDir, entry), join(dataDir, entry));
  }

  if (!existsSync(join(dataDir, MARKER_FILE))) {
    throw new Error("Swap completed but the engine marker is missing.");
  }

  rmSync(stage, { recursive: true, force: true });
  console.log(
    `Migration complete: PostgreSQL ${source.pgMajor} -> ${targetCounts.pgMajor} (${targetCounts.tables.length} tables)`,
  );
  return backupPath;
}

function markerReportState(markerState) {
  return markerState.status === "present" ? markerState.marker : null;
}

function printPlan() {
  const dataDir = resolveDataDir();
  const markerState = readMarkerState(dataDir);
  const pgVersion = readPgVersion(dataDir);
  const autoMigrate = parseAutoMigrate(process.env.PGLITE_AUTO_MIGRATE);
  const failure = readFailure();
  const installed = readInstalledEngineVersion();

  console.log(
    JSON.stringify(
      {
        ok: true,
        dataDir,
        pgVersion,
        marker: markerReportState(markerState),
        autoMigrate,
        failure,
        plan: planStartup({
          marker:
            markerState.status === "present" ? markerState.marker : undefined,
          markerUnreadable: markerState.status === "unreadable",
          pgVersion,
          autoMigrate,
          installedEngine: installed,
        }),
        installed: {
          target: installed,
          targetPostgresMajor: TARGET_POSTGRES_MAJOR,
          legacy: engineVersion("pglite-legacy"),
        },
      },
      null,
      2,
    ),
  );
}

async function gate({ forceMigrate }) {
  const dataDir = resolveDataDir();
  const markerState = readMarkerState(dataDir);
  const pgVersion = readPgVersion(dataDir);
  const autoMigrate = forceMigrate
    ? "pg18"
    : parseAutoMigrate(process.env.PGLITE_AUTO_MIGRATE);
  const failure = readFailure();

  if (failure && !forceMigrate && process.env.PGLITE_MIGRATE_RETRY !== "1") {
    console.error(formatFailure(failure));
    process.exit(1);
  }

  const installedEngine = readInstalledEngineVersion();
  const plan = planStartup({
    marker: markerState.status === "present" ? markerState.marker : undefined,
    markerUnreadable: markerState.status === "unreadable",
    pgVersion,
    autoMigrate,
    installedEngine,
  });

  if (plan === "refuse-marker") {
    console.error(
      formatMarkerRefusal({
        dataDir,
        marker: markerReportState(markerState),
        markerUnreadable: markerState.status === "unreadable",
        installedEngine,
      }),
    );
    process.exit(1);
  }

  if (plan === "refuse-newer") {
    console.error(
      `The database at ${dataDir} is from a newer PostgreSQL than this image supports (${pgVersion} > ${TARGET_POSTGRES_MAJOR}). Use a newer image or restore an older backup.`,
    );
    process.exit(1);
  }

  if (plan === "refuse-legacy") {
    console.error(
      gateInstructions({
        dataDir,
        backupDir: process.env.PGLITE_BACKUP_DIR,
      }),
    );
    process.exit(1);
  }

  if (plan !== "migrate") {
    if (failure) clearFailure();
    return;
  }

  const context = { backupPath: null };
  try {
    await performMigration(dataDir, context);
    clearFailure();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    writeFailure({
      at: new Date().toISOString(),
      error: message,
      dataDir,
      backupPath: context.backupPath,
    });
    console.error(`PGlite engine migration failed: ${message}`);
    console.error(
      "The existing database was not modified. Fix the cause, then set PGLITE_MIGRATE_RETRY=1 (or remove the failure marker) to try again.",
    );
    process.exit(1);
  }
}

const args = new Set(process.argv.slice(2));
if (args.has("--check")) {
  printPlan();
} else {
  gate({ forceMigrate: args.has("--migrate") }).catch((error) => {
    console.error(
      "PGlite engine gate failed:",
      error instanceof Error ? error.message : String(error),
    );
    process.exit(1);
  });
}
