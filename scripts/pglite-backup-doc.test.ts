import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

function readDoc(path: string): string {
  return readFileSync(resolve(ROOT, path), "utf8");
}

describe("PGlite backup and restore documentation", () => {
  it("stops the app before taking a scheduled volume snapshot", () => {
    const docs = readDoc("docs/deployment/backups.md");
    const stopIndex = docs.indexOf(
      "docker compose -f docker-compose.lite.yml stop app",
    );
    const tarIndex = docs.indexOf("tar czf /backup/pglite-");
    expect(stopIndex).toBeGreaterThan(-1);
    expect(tarIndex).toBeGreaterThan(stopIndex);
  });

  it("clears hidden dotfiles when restoring over a PGlite volume", () => {
    for (const path of [
      "docs/deployment/backups.md",
      "docs/deployment/lite.md",
    ]) {
      const docs = readDoc(path);
      expect(docs, path).toContain("/data/* /data/.[!.]* /data/..?*");
      expect(docs, path).not.toMatch(/rm -rf \/data\/\*(?! \/data\/\.)/);
    }
  });
});
