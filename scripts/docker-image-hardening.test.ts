import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

function dockerfile(): string {
  return readFileSync(resolve(ROOT, "Dockerfile"), "utf8");
}

function stage(name: string): string {
  const sections = dockerfile().split(/\r?\n(?=FROM )/);
  const match = sections.find((section) =>
    new RegExp(`^FROM .+ AS ${name}\\s*$`, "m").test(section),
  );
  if (!match) throw new Error(`Dockerfile stage ${name} not found`);
  return match;
}

describe("Docker image hardening", () => {
  it("applies Debian security updates in the base stage before installing tools", () => {
    const base = stage("base");
    const updateIndex = base.indexOf("apt-get update");
    const upgradeIndex = base.indexOf("apt-get upgrade -y");
    const installIndex = base.indexOf(
      "apt-get install -y --no-install-recommends curl openssl",
    );

    expect(updateIndex).toBeGreaterThan(-1);
    expect(upgradeIndex).toBeGreaterThan(updateIndex);
    expect(installIndex).toBeGreaterThan(upgradeIndex);
    expect(base).toContain("rm -rf /var/lib/apt/lists/*");
  });

  it("removes the bundled npm tooling from the runtime image", () => {
    const runner = stage("runner");
    const pruneIndex = runner.indexOf(
      "npm prune --production --legacy-peer-deps",
    );
    const removeIndex = runner.indexOf(
      "rm -rf /usr/local/lib/node_modules/npm",
    );
    expect(pruneIndex).toBeGreaterThan(-1);
    expect(removeIndex).toBeGreaterThan(pruneIndex);
    expect(runner).toContain("/usr/local/lib/node_modules/corepack");
    expect(runner).toContain("rm -f /usr/local/bin/npm /usr/local/bin/npx");
    expect(runner).toContain("/usr/local/bin/corepack");
  });

  it("runs container migrations and seeding through the local Prisma CLI", () => {
    const entrypoint = readFileSync(
      resolve(ROOT, "scripts/docker-entrypoint.sh"),
      "utf8",
    );
    expect(entrypoint).toContain('PRISMA_CLI="./node_modules/.bin/prisma"');
    expect(entrypoint).toContain('"${PRISMA_CLI}" migrate deploy');
    expect(entrypoint).toContain('"${PRISMA_CLI}" db seed');
    expect(entrypoint).not.toMatch(/\bnpx\b/);
  });
});
