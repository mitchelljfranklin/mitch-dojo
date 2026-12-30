import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

describe("CI workflow", () => {
  const workflow = readFileSync(
    resolve(ROOT, ".github/workflows/ci.yml"),
    "utf8",
  );

  it("validates the docs build on every push and PR", () => {
    expect(workflow).toMatch(/run:\s*npm run docs:build/);
  });

  it("runs Playwright e2e against a migrated and seeded test database", () => {
    expect(workflow).toContain(
      "postgresql://ci:ci@localhost:5432/mitch_dojo_e2e_test",
    );
    expect(workflow).toMatch(/run:\s*npx prisma migrate deploy/);
    expect(workflow).toMatch(/run:\s*npx prisma db seed/);
    expect(workflow).toMatch(
      /run:\s*npx playwright install --with-deps chromium/,
    );
    expect(workflow).toMatch(/run:\s*npm run test:e2e/);
  });
});
