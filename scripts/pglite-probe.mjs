// Probes an existing PGlite data dir given as argv[2]. Refuses missing or
// uninitialised directories, runs the single-process port guard, and checks
// the on-disk engine before loading PGlite so a mismatched probe cannot open
// (or initialise) the wrong directory.
import { existsSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  TARGET_POSTGRES_MAJOR,
  formatMarkerRefusal,
  planStartup,
  readInstalledEngineVersion,
  readMarkerState,
  readPgVersion,
} from "./pglite-engine-helpers.mjs";
import { assertNoDevServer } from "./pglite-guard.mjs";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(message);
  process.exit(1);
}

const dirArg = process.argv[2];
if (!dirArg) {
  fail("Usage: node scripts/pglite-probe.mjs <data-dir>");
}

const dir = resolve(dirArg);
if (!existsSync(dir)) {
  fail(
    `Refusing to probe ${dir}: the directory does not exist. A probe must not initialise a new database.`,
  );
}
if (!statSync(dir).isDirectory()) {
  fail(`Refusing to probe ${dir}: the path is not a directory.`);
}

await assertNoDevServer();

const installedEngine = readInstalledEngineVersion(appRoot);
const markerState = readMarkerState(dir);
const marker =
  markerState.status === "present" ? markerState.marker : undefined;
const markerUnreadable = markerState.status === "unreadable";
const pgVersion = readPgVersion(dir);
const plan = planStartup({
  marker,
  markerUnreadable,
  pgVersion,
  autoMigrate: null,
  installedEngine,
});

if (plan === "refuse-marker") {
  fail(
    formatMarkerRefusal({
      dataDir: dir,
      marker,
      markerUnreadable,
      installedEngine,
    }),
  );
}

if (plan === "refuse-newer") {
  fail(
    `Refusing to probe ${dir}: it is PostgreSQL ${pgVersion}, newer than the PostgreSQL ${TARGET_POSTGRES_MAJOR} engine this build ships.`,
  );
}

if (plan === "refuse-legacy") {
  fail(
    `Refusing to probe ${dir}: it is PostgreSQL ${pgVersion}, but this probe runs PostgreSQL ${TARGET_POSTGRES_MAJOR} (PGlite ${installedEngine}). ` +
      "Opening it in place would show an empty database. Migrate it once first with `node scripts/pglite-engine.mjs --migrate`; " +
      "see docs/deployment/pglite-pg18-migration.md.",
  );
}

if (plan === "fresh") {
  fail(
    `Refusing to probe ${dir}: no PG_VERSION was found, so it is not an initialised PGlite database.`,
  );
}

if (plan !== "ok") {
  fail(`Refusing to probe ${dir}: unsupported startup plan "${plan}".`);
}

const { PGlite } = await import("@electric-sql/pglite");
const db = new PGlite(dir);
try {
  const result = await db.query("SELECT 1 AS ok");
  console.log("open ok:", JSON.stringify(result.rows[0]));
} catch (error) {
  console.error("probe failed:", error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
