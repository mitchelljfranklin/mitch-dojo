// Pure helpers for the PGlite engine migration and its boot gate. Kept free
// of database/engine imports so they can be unit-tested and used by every
// script without loading a PGlite build.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const TARGET_POSTGRES_MAJOR = 18;
export const MARKER_FILE = ".mitch-dojo-db.json";
export const MARKER_SCHEMA_VERSION = 1;
export const FAILURE_FILE = ".pglite-migration-failed.json";

export function readPgVersion(dataDir) {
  const path = join(dataDir, "PG_VERSION");
  if (!existsSync(path)) return null;
  return readFileSync(path, "utf8").trim() || null;
}

export function readMarkerState(dataDir) {
  const path = join(dataDir, MARKER_FILE);
  if (!existsSync(path)) return { status: "absent" };
  try {
    return {
      status: "present",
      marker: JSON.parse(readFileSync(path, "utf8")),
    };
  } catch {
    return { status: "unreadable" };
  }
}

export function readMarker(dataDir) {
  const state = readMarkerState(dataDir);
  return state.status === "present" ? state.marker : null;
}

export function writeMarker(dataDir, marker) {
  writeFileSync(
    join(dataDir, MARKER_FILE),
    `${JSON.stringify(marker, null, 2)}\n`,
    "utf8",
  );
}

export function readInstalledEngineVersion(rootDir = process.cwd()) {
  const packagePath = join(
    rootDir,
    "node_modules",
    "@electric-sql",
    "pglite",
    "package.json",
  );
  return JSON.parse(readFileSync(packagePath, "utf8")).version;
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

function engineSeries(version) {
  if (typeof version !== "string") return null;
  const match = /^(\d+)\.(\d+)\./.exec(version.trim());
  return match ? `${match[1]}.${match[2]}` : null;
}

// Returns a human-readable reason when an engine marker disagrees with this
// image, or null when it is compatible (undefined means no marker file).
export function markerMismatchReason(marker, installedEngine) {
  if (marker === undefined) return null;
  if (marker === null || typeof marker !== "object" || Array.isArray(marker)) {
    return "the marker is not a JSON object";
  }
  if (marker.schemaVersion !== MARKER_SCHEMA_VERSION) {
    return `unsupported marker schemaVersion ${String(marker.schemaVersion)}`;
  }
  if (marker.postgresMajor !== TARGET_POSTGRES_MAJOR) {
    return `the marker records PostgreSQL ${String(marker.postgresMajor)}, expected ${TARGET_POSTGRES_MAJOR}`;
  }
  const markerSeries = engineSeries(marker.engine);
  const installedSeries = engineSeries(installedEngine);
  if (!markerSeries || markerSeries !== installedSeries) {
    return `the marker records PGlite ${String(marker.engine)}, expected ${installedEngine}`;
  }
  return null;
}

// Decides what the boot gate should do.
//   fresh         no PG_VERSION yet: first run, initialise normally
//   ok            already on the target engine and compatible marker
//   migrate       legacy database and the operator authorised this boundary
//   refuse-legacy legacy database without authorisation
//   refuse-newer  database from a newer PostgreSQL than this image supports
//   refuse-marker database marker is unreadable or does not match this image
export function planStartup({
  pgVersion,
  autoMigrate,
  marker,
  markerUnreadable = false,
  installedEngine,
}) {
  const major = pgVersion ? Number.parseInt(pgVersion, 10) : null;
  if (
    major !== null &&
    Number.isFinite(major) &&
    major > TARGET_POSTGRES_MAJOR
  ) {
    return "refuse-newer";
  }
  if (markerUnreadable || markerMismatchReason(marker, installedEngine)) {
    return "refuse-marker";
  }
  if (!pgVersion) return "fresh";
  if (!Number.isFinite(major)) return "refuse-legacy";
  if (major === TARGET_POSTGRES_MAJOR) return "ok";
  return autoMigrate === "pg18" ? "migrate" : "refuse-legacy";
}

export function formatMarkerRefusal({
  dataDir,
  marker,
  markerUnreadable = false,
  installedEngine,
}) {
  const markerRecord =
    marker && typeof marker === "object" && !Array.isArray(marker)
      ? marker
      : null;
  const reason = markerUnreadable
    ? "the marker file is unreadable"
    : (markerMismatchReason(marker, installedEngine) ?? "incompatible marker");
  let markerDescription = "unreadable";
  if (!markerUnreadable) {
    if (markerRecord) {
      markerDescription = `PostgreSQL ${String(markerRecord.postgresMajor ?? "unknown")}, PGlite ${String(markerRecord.engine ?? "unknown")}, schema v${String(markerRecord.schemaVersion ?? "unknown")}`;
    } else if (marker !== undefined) {
      markerDescription = JSON.stringify(marker);
    }
  }
  return [
    `The embedded database at ${dataDir} has an engine marker that does not match this image.`,
    `  Marker:    ${markerDescription}`,
    `  Installed: PostgreSQL ${TARGET_POSTGRES_MAJOR}, PGlite ${installedEngine}`,
    `  Reason:    ${reason}`,
    "",
    "Refusing to open the directory so incompatible data is not misread or replaced.",
    "Restore the matching image/backup, or follow docs/deployment/pglite-pg18-migration.md.",
  ].join("\n");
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
