import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { assertPgliteEngine } from "@/lib/pglite-engine-guard";

function makeDataDir(version?: string): string {
  const dir = mkdtempSync(join(tmpdir(), "pglite-guard-"));
  if (version) writeFileSync(join(dir, "PG_VERSION"), `${version}\n`, "utf8");
  return dir;
}

describe("assertPgliteEngine", () => {
  it("allows a fresh directory", () => {
    const dir = makeDataDir();
    expect(() => assertPgliteEngine(dir)).not.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it("allows the current PostgreSQL major", () => {
    const dir = makeDataDir("18");
    expect(() => assertPgliteEngine(dir)).not.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it("refuses a legacy directory and names the migration", () => {
    const dir = makeDataDir("17");
    expect(() => assertPgliteEngine(dir)).toThrow(/PostgreSQL 17/);
    expect(() => assertPgliteEngine(dir)).toThrow(/PGLITE_AUTO_MIGRATE=pg18/);
    rmSync(dir, { recursive: true, force: true });
  });
});
