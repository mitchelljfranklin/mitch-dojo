import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const ENTRYPOINT = join(ROOT, "scripts", "docker-entrypoint.sh");
const workDirs: string[] = [];

afterAll(() => {
  for (const dir of workDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function toPosixPath(filePath: string): string {
  const normalized = filePath.replaceAll("\\", "/");
  const driveMatch = /^([A-Za-z]):\/(.*)$/.exec(normalized);
  if (!driveMatch) return normalized;
  return `/${driveMatch[1].toLowerCase()}/${driveMatch[2]}`;
}

function toPosixPathList(pathValue: string): string {
  if (process.platform !== "win32") return pathValue;
  return pathValue.split(";").filter(Boolean).map(toPosixPath).join(":");
}

function findShell(): string {
  if (process.platform !== "win32") return "sh";
  for (const candidate of [
    "C:\\Program Files\\Git\\bin\\bash.exe",
    "C:\\Program Files\\Git\\usr\\bin\\sh.exe",
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error("Git Bash is required to run the entrypoint test on Windows");
}

function makeAppRoot(): {
  root: string;
  seedMarkerPath: string;
  binDir: string;
} {
  const root = mkdtempSync(join(tmpdir(), "docker-entrypoint-"));
  workDirs.push(root);
  const binDir = join(root, "bin");
  const prismaBinDir = join(root, "node_modules", ".bin");
  const storageDir = join(root, ".storage");
  mkdirSync(binDir, { recursive: true });
  mkdirSync(prismaBinDir, { recursive: true });
  mkdirSync(storageDir, { recursive: true });
  writeFileSync(
    join(prismaBinDir, "prisma"),
    [
      "#!/bin/sh",
      'case "$*" in',
      '  "migrate deploy") exit 0 ;;',
      '  "db seed")',
      '    if [ "${FAKE_SEED_FAIL:-0}" = "1" ]; then',
      '      echo "simulated seed failure" >&2',
      "      exit 1",
      "    fi",
      "    exit 0",
      "    ;;",
      "esac",
      'echo "unexpected prisma invocation: $*" >&2',
      "exit 2",
      "",
    ].join("\n"),
    { encoding: "utf8", mode: 0o755 },
  );
  writeFileSync(
    join(binDir, "npx"),
    [
      "#!/bin/sh",
      'echo "npx must not be called in the runtime image" >&2',
      "exit 1",
      "",
    ].join("\n"),
    { encoding: "utf8", mode: 0o755 },
  );
  writeFileSync(
    join(binDir, "node"),
    ["#!/bin/sh", 'echo "fake server: $*"', "exit 0", ""].join("\n"),
    { encoding: "utf8", mode: 0o755 },
  );
  return {
    root,
    seedMarkerPath: join(storageDir, ".seeded"),
    binDir,
  };
}

function runEntrypoint(
  extraEnv: Record<string, string> = {},
  options: { writeSeedMarker?: boolean } = {},
) {
  const app = makeAppRoot();
  if (options.writeSeedMarker) {
    writeFileSync(app.seedMarkerPath, "", "utf8");
  }
  const shell = findShell();
  const shellPath =
    process.platform === "win32"
      ? `${toPosixPath(app.binDir)}:${toPosixPathList(process.env.PATH ?? "")}`
      : `${app.binDir}:${process.env.PATH ?? ""}`;
  const scriptArgument =
    process.platform === "win32" ? toPosixPath(ENTRYPOINT) : ENTRYPOINT;
  const result = spawnSync(shell, [scriptArgument], {
    cwd: app.root,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: shellPath,
      DATABASE_PROVIDER: "postgres",
      SEED_MARKER_PATH: app.seedMarkerPath,
      ...extraEnv,
    },
  });
  return { ...result, seedMarkerPath: app.seedMarkerPath };
}

describe("docker entrypoint seed handling", () => {
  it("aborts startup when seeding fails and leaves the marker unwritten", () => {
    const result = runEntrypoint({ FAKE_SEED_FAIL: "1" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("seed failed");
    expect(result.stdout).not.toContain("starting server");
    expect(result.stdout).not.toContain("fake server");
    expect(result.stdout).not.toContain("seed complete");
    expect(existsSync(result.seedMarkerPath)).toBe(false);
  });

  it("starts the server and writes the seed marker after a successful seed", () => {
    const result = runEntrypoint();

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("seed complete");
    expect(result.stdout).toContain("starting server");
    expect(result.stdout).toContain("fake server: server.js");
    expect(existsSync(result.seedMarkerPath)).toBe(true);
  });

  it("skips seeding when the marker already exists", () => {
    const result = runEntrypoint({}, { writeSeedMarker: true });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("seed already applied");
    expect(result.stdout).toContain("fake server: server.js");
  });
});
