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
});
