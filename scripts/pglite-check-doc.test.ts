import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

describe("PGlite --check documentation", () => {
  const doc = readFileSync(
    resolve(ROOT, "docs/deployment/pglite-pg18-migration.md"),
    "utf8",
  );
  const section = doc
    .split("## Check without changing anything")[1]
    ?.split("## If the migration stops")[0];

  it("documents a check command that bypasses the container entrypoint", () => {
    expect(section).toBeDefined();
    expect(section).toContain("--entrypoint node");
    expect(section).toContain("--no-deps");
    expect(section).toContain("scripts/pglite-engine.mjs --check");
  });
});
