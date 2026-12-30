import {
  TARGET_POSTGRES_MAJOR,
  formatMarkerRefusal,
  markerMismatchReason,
  readInstalledEngineVersion,
  readMarkerState,
  readPgVersion,
} from "../scripts/pglite-engine-helpers.mjs";

// The embedded PostgreSQL major this build runs. A data directory from an
// older major cannot be opened in place: the engine sees an empty database
// (this is what made the v0.2.0 lite upgrade start fresh). The container boot
// gate handles deployments; this guard covers `next dev`, seeds and any other
// process that opens the directory directly.
export const PGLITE_POSTGRES_MAJOR = TARGET_POSTGRES_MAJOR;

export function assertPgliteEngine(dataDir: string): void {
  const version = readPgVersion(dataDir);
  if (version !== null && version !== String(PGLITE_POSTGRES_MAJOR)) {
    throw new Error(
      `The embedded database at ${dataDir} is PostgreSQL ${version}, but this build runs PostgreSQL ${PGLITE_POSTGRES_MAJOR}. ` +
        "Run the one-time engine migration first: set PGLITE_AUTO_MIGRATE=pg18 in the container, or run `node scripts/pglite-engine.mjs --migrate` locally. " +
        "The existing data is intact; see docs/deployment/pglite-pg18-migration.md.",
    );
  }

  const markerState = readMarkerState(dataDir);
  if (markerState.status === "absent") return;

  const installedEngine = readInstalledEngineVersion();
  const marker =
    markerState.status === "present" ? markerState.marker : undefined;
  const markerUnreadable = markerState.status === "unreadable";
  if (
    !markerUnreadable &&
    markerMismatchReason(marker, installedEngine) === null
  ) {
    return;
  }

  throw new Error(
    formatMarkerRefusal({
      dataDir,
      marker,
      markerUnreadable,
      installedEngine,
    }),
  );
}
