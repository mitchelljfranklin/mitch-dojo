import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { assertPgliteEngine } from "@/lib/pglite-engine-guard";

function makeDataDir(version?: string, marker?: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), "pglite-guard-"));
  if (version) writeFileSync(join(dir, "PG_VERSION"), `${version}\n`, "utf8");
  if (marker !== undefined) {
    writeFileSync(
      join(dir, ".mitch-dojo-db.json"),
      typeof marker === "string" ? marker : JSON.stringify(marker),
      "utf8",
    );
  }
  return dir;
}

const validMarker = {
  schemaVersion: 1,
  engine: "0.5.17",
  postgresMajor: 18,
  database: "postgres",
};

describe("assertPgliteEngine", () => {
  it("allows a fresh directory", () => {
    const dir = makeDataDir();
    expect(() => assertPgliteEngine(dir)).not.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it("allows the current PostgreSQL major with or without a marker", () => {
    for (const marker of [undefined, validMarker]) {
      const dir = makeDataDir("18", marker);
      expect(() => assertPgliteEngine(dir)).not.toThrow();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a legacy directory and names the migration", () => {
    const dir = makeDataDir("17");
    expect(() => assertPgliteEngine(dir)).toThrow(/PostgreSQL 17/);
    expect(() => assertPgliteEngine(dir)).toThrow(/PGLITE_AUTO_MIGRATE=pg18/);
    rmSync(dir, { recursive: true, force: true });
  });

  it("allows a compatible marker from an earlier patch release", () => {
    const dir = makeDataDir("18", { ...validMarker, engine: "0.5.10" });
    expect(() => assertPgliteEngine(dir)).not.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it("refuses a mismatched or unreadable engine marker", () => {
    for (const marker of [
      { ...validMarker, schemaVersion: 2 },
      { ...validMarker, postgresMajor: 17 },
      { ...validMarker, engine: "0.4.6" },
      null,
      [],
      "{not json",
    ]) {
      const dir = makeDataDir("18", marker);
      expect(() => assertPgliteEngine(dir)).toThrow(/marker/);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
