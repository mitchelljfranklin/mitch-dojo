import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const workDirs: string[] = [];

afterAll(() => {
  for (const dir of workDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function dockerBuildInfoScript(): string {
  const dockerfile = readFileSync(join(ROOT, "Dockerfile"), "utf8");
  const prefix = 'RUN node -e "';
  const line = dockerfile
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(prefix) && entry.endsWith('"'));
  if (!line) throw new Error("Dockerfile build-info RUN command not found");
  return line.slice(prefix.length, -1);
}

function runBuildInfoScript(buildCommit: string | undefined) {
  const script = dockerBuildInfoScript();
  const dir = mkdtempSync(join(tmpdir(), "docker-build-info-"));
  workDirs.push(dir);
  mkdirSync(join(dir, ".next"), { recursive: true });
  const env = { ...process.env };
  if (buildCommit === undefined) {
    delete env.BUILD_COMMIT;
  } else {
    env.BUILD_COMMIT = buildCommit;
  }
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: dir,
    encoding: "utf8",
    env,
  });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(
    readFileSync(join(dir, ".next", "build-info.json"), "utf8"),
  );
}

function globToRegExp(pattern: string): RegExp {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const character = pattern[index]!;
    if (character === "*") {
      if (pattern[index + 1] === "*") {
        if (pattern[index + 2] === "/") {
          source += "(?:.*/)?";
          index += 2;
        } else {
          source += ".*";
          index += 1;
        }
      } else {
        source += "[^/]*";
      }
    } else if (character === "?") {
      source += "[^/]";
    } else if ("\\^$+?.()|{}[]".includes(character)) {
      source += `\\${character}`;
    } else {
      source += character;
    }
  }
  return new RegExp(`^${source}(?:/.*)?$`);
}

function isIgnoredByDockerignore(
  filePath: string,
  patterns: string[],
): boolean {
  let ignored = false;
  for (const rawPattern of patterns) {
    const isNegated = rawPattern.startsWith("!");
    const pattern = isNegated ? rawPattern.slice(1) : rawPattern;
    const normalized = pattern.replace(/^\/+|\/+$/g, "");
    if (globToRegExp(normalized).test(filePath)) {
      ignored = !isNegated;
    }
  }
  return ignored;
}

describe("docker build-info", () => {
  it("declares the BUILD_COMMIT build arg", () => {
    const dockerfile = readFileSync(join(ROOT, "Dockerfile"), "utf8");
    expect(dockerfile).toMatch(
      /FROM base AS build\s*\nARG BUILD_COMMIT=unknown/,
    );
    expect(dockerfile).toContain("process.env.BUILD_COMMIT");
  });

  it("records the short source commit passed by the build", () => {
    const sha = "abcdef0123456789abcdef0123456789abcdef01";
    const expectedVersion = JSON.parse(
      readFileSync(join(ROOT, "package.json"), "utf8"),
    ).version;
    const info = runBuildInfoScript(sha);

    expect(info.commit).toBe("abcdef0");
    expect(info.version).toBe(expectedVersion);
    expect(Number.isFinite(Date.parse(info.buildTime))).toBe(true);
  });

  it("records unknown for a missing or malformed commit", () => {
    expect(runBuildInfoScript(undefined).commit).toBe("unknown");
    expect(runBuildInfoScript("").commit).toBe("unknown");
    expect(runBuildInfoScript("unknown").commit).toBe("unknown");
    expect(runBuildInfoScript("not-a-commit").commit).toBe("unknown");
  });

  it("accepts an uppercase source commit", () => {
    expect(runBuildInfoScript("ABCDEF0123456789").commit).toBe("ABCDEF0");
  });

  it("ignores secrets and local state in the docker context", () => {
    const patterns = readFileSync(join(ROOT, ".dockerignore"), "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));

    for (const pattern of [
      "**/.env*",
      "!**/.env.example",
      "**/*.pem",
      ".storage",
      ".data",
      ".pglite-test",
      "coverage",
      "test-results",
      "playwright-report",
      "e2e/.checkin-token",
      "e2e/.ratelimit-original",
      "e2e/.portal-token",
      "docs",
      "mockups",
      "*.tsbuildinfo",
      "prisma/generated",
    ]) {
      expect(patterns).toContain(pattern);
    }
  });

  it("keeps the build context required to compile the image", () => {
    const patterns = readFileSync(join(ROOT, ".dockerignore"), "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));

    for (const required of [
      "e2e",
      "scripts",
      "messages",
      "public",
      "prisma",
      "lib",
      "app",
      "components",
      "hooks",
      "emails",
      "next.config.ts",
      "package.json",
    ]) {
      expect(patterns).not.toContain(required);
    }

    expect(isIgnoredByDockerignore(".env.local", patterns)).toBe(true);
    expect(isIgnoredByDockerignore(".env.production", patterns)).toBe(true);
    expect(isIgnoredByDockerignore("prisma/.env", patterns)).toBe(true);
    expect(isIgnoredByDockerignore(".env.example", patterns)).toBe(false);
    expect(isIgnoredByDockerignore("prisma/.env.example", patterns)).toBe(
      false,
    );
    expect(isIgnoredByDockerignore("local.pem", patterns)).toBe(true);
    expect(isIgnoredByDockerignore("certs/server.pem", patterns)).toBe(true);
    expect(isIgnoredByDockerignore("README.md", patterns)).toBe(true);
    expect(isIgnoredByDockerignore("lib/pdf/fonts/README.md", patterns)).toBe(
      false,
    );
    expect(isIgnoredByDockerignore("e2e/.checkin-token", patterns)).toBe(true);
    expect(isIgnoredByDockerignore("e2e/.ratelimit-original", patterns)).toBe(
      true,
    );
    expect(isIgnoredByDockerignore("e2e/.portal-token", patterns)).toBe(true);
    expect(isIgnoredByDockerignore("e2e/global-teardown.ts", patterns)).toBe(
      false,
    );
    expect(
      isIgnoredByDockerignore("scripts/e2e-state-hygiene.test.ts", patterns),
    ).toBe(false);
    expect(
      isIgnoredByDockerignore("prisma/generated/client.ts", patterns),
    ).toBe(true);
    expect(isIgnoredByDockerignore("prisma/schema.prisma", patterns)).toBe(
      false,
    );
  });

  it("lets local compose builds pass BUILD_COMMIT and defaults safely", () => {
    for (const file of ["docker-compose.yml", "docker-compose.lite.yml"]) {
      const compose = readFileSync(join(ROOT, file), "utf8");
      expect(compose).toMatch(
        /args:\s*\n\s*BUILD_COMMIT:\s*"\$\{BUILD_COMMIT:-unknown\}"/,
      );
    }
  });
});
