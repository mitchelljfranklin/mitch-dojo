// Pure helpers for the PGlite engine migration and its boot gate. Kept free
// of database/engine imports so they can be unit-tested and used by every
// script without loading a PGlite build.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const TARGET_POSTGRES_MAJOR = 18;
export const MARKER_FILE = ".mitch-dojo-db.json";
export const FAILURE_FILE = ".pglite-migration-failed.json";

export function readPgVersion(dataDir) {
  const path = join(dataDir, "PG_VERSION");
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8").trim() || null;
}

export function readMarker(dataDir) {
  const path = join(dataDir, MARKER_FILE);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

export function writeMarker(dataDir, marker) {
  writeFileSync(
    join(dataDir, MARKER_FILE),
    `${JSON.stringify(marker, null, 2)}\n`,
    "utf8",
  );
}

// The env is a target, not a boolean: leaving `true` in a compose file must
// not authorise a future PostgreSQL 19 migration by accident.
export function parseAutoMigrate(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "pg18" || normalized === "18" || normalized === "0.5") {
    return "pg18";
  }
  return null;
}

// Decides what the boot gate should do.
//   fresh        no PG_VERSION yet: first run, initialise normally
//   ok           already on the target engine
//   migrate      legacy database and the operator authorised this boundary
//   refuse-legacy legacy database without authorisation
//   refuse-newer  database from a newer PostgreSQL than this image supports
export function planStartup({ pgVersion, autoMigrate }) {
  if (!pgVersion) return "fresh";

  const major = Number.parseInt(pgVersion, 10);
  if (!Number.isFinite(major)) return "refuse-legacy";
  if (major > TARGET_POSTGRES_MAJOR) return "refuse-newer";
  if (major === TARGET_POSTGRES_MAJOR) return "ok";
  return autoMigrate === "pg18" ? "migrate" : "refuse-legacy";
}

export function gateInstructions({ dataDir, backupDir }) {
  return [
    `The embedded database at ${dataDir} is PostgreSQL 17, but this image`,
    `ships PostgreSQL ${TARGET_POSTGRES_MAJOR}. It cannot be opened in place without`,
    "losing access to the existing data (nothing is deleted; the app would",
    "start empty).",
    "",
    "The container will not start until the one-time migration is authorised.",
    "Add this line to the app service environment in your compose file:",
    "",
    "  PGLITE_AUTO_MIGRATE: pg18",
    "",
    "then run `docker compose up -d` again. The migration takes a snapshot",
    `into ${backupDir ?? "the backups volume"} first and keeps the source until it has verified the copy.`,
  ].join("\n");
}

export function formatFailure(failure) {
  return [
    "PGlite engine migration previously failed and the container is staying down.",
    "",
    `  When:  ${failure?.at ?? "unknown"}`,
    `  Error: ${failure?.error ?? "unknown"}`,
    `  Backup: ${failure?.backupPath ?? "see the backups volume"}`,
    "",
    "The existing database was not modified. Fix the cause, then either",
    "remove the failure marker or set PGLITE_MIGRATE_RETRY=1 to try again.",
  ].join("\n");
}
