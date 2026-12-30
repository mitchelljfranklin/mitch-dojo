import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const MOJIBAKE =
  /[\u00c2\u00c3\u00e2\u00c5\u00c6][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]/;

function markdownFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".vitepress") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...markdownFiles(path));
    else if (entry.name.endsWith(".md")) files.push(path);
  }
  return files;
}

describe("documentation encoding", () => {
  it("ships UTF-8 markdown with no BOM or cp1252 mojibake", () => {
    const files = [
      ...markdownFiles(join(ROOT, "docs")),
      ...readdirSync(ROOT)
        .filter((name) => name.endsWith(".md"))
        .map((name) => join(ROOT, name)),
    ];
    for (const file of files) {
      const bytes = readFileSync(file);
      expect(
        bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
        `${relative(ROOT, file)} has a UTF-8 BOM`,
      ).toBe(false);
      const text = bytes.toString("utf8");
      expect(text, relative(ROOT, file)).not.toContain("\uFFFD");
      expect(text, relative(ROOT, file)).not.toMatch(MOJIBAKE);
    }
  });

  it("restores readable punctuation in the memberships guide", () => {
    const memberships = readFileSync(
      join(ROOT, "docs/user-guides/memberships.md"),
      "utf8",
    );
    expect(memberships).toContain("phase — recording payments");
    expect(memberships).toContain("**Memberships → Import**");
    expect(memberships).toContain("(`payment-manual:…`)");
  });
});
