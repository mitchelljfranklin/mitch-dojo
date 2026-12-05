import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The embedded PostgreSQL major this build runs. A data directory from an
// older major cannot be opened in place: the engine sees an empty database
// (this is what made the v0.2.0 lite upgrade start fresh). The container boot
// gate handles deployments; this guard covers `next dev`, seeds and any other
// process that opens the directory directly.
export const PGLITE_POSTGRES_MAJOR = 18;

export function assertPgliteEngine(dataDir: string): void {
  const versionPath = join(dataDir, "PG_VERSION");
  if (!existsSync(versionPath)) return;

  const version = readFileSync(versionPath, "utf8").trim();
  if (version === String(PGLITE_POSTGRES_MAJOR)) return;

  throw new Error(
    `The embedded database at ${dataDir} is PostgreSQL ${version}, but this build runs PostgreSQL ${PGLITE_POSTGRES_MAJOR}. ` +
      "Run the one-time engine migration first: set PGLITE_AUTO_MIGRATE=pg18 in the container, or run `node scripts/pglite-engine.mjs --migrate` locally. " +
      "The existing data is intact; see docs/deployment/pglite-pg18-migration.md.",
  );
}
