import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { readInstalledEngineVersion } from "../scripts/pglite-engine-helpers.mjs";

vi.setConfig({ testTimeout: 180_000 });

const ROOT = resolve(import.meta.dirname, "..");
const PROBE_SCRIPT = join(ROOT, "scripts", "pglite-probe.mjs");
const workDirs: string[] = [];
let closedHealthUrl = "";

function getClosedPortUrl(): Promise<string> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => {
        if (error) reject(error);
        else resolvePort(`http://127.0.0.1:${port}/api/health`);
      });
    });
  });
}

function listenHealth(): Promise<{
  server: http.Server;
  url: string;
}> {
  return new Promise((resolveServer) => {
    const server = http.createServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end('{"status":"ok"}');
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolveServer({
        server,
        url: `http://127.0.0.1:${port}/api/health`,
      });
    });
  });
}

function closeServer(server: http.Server): Promise<void> {
  server.closeAllConnections();
  return new Promise((resolveClose) => {
    server.close(() => resolveClose());
  });
}

beforeAll(async () => {
  closedHealthUrl = await getClosedPortUrl();
});

afterAll(() => {
  for (const dir of workDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeWorkDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "pglite-probe-"));
  workDirs.push(dir);
  return dir;
}

function runProbe(args: string[], healthUrl = closedHealthUrl) {
  return spawnSync(process.execPath, [PROBE_SCRIPT, ...args], {
    encoding: "utf8",
    cwd: ROOT,
    maxBuffer: 32 * 1024 * 1024,
    env: {
      ...process.env,
      PGLITE_GUARD_HEALTH_URL: healthUrl,
    },
  });
}

describe("pglite probe guards", () => {
  it("requires a data directory and refuses to create one", () => {
    const noArg = runProbe([]);
    expect(noArg.status).toBe(1);
    expect(noArg.stderr).toContain("Usage:");

    const missingDir = join(makeWorkDir(), "missing");
    const missing = runProbe([missingDir]);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("does not exist");
    expect(existsSync(missingDir)).toBe(false);

    const filePath = join(makeWorkDir(), "not-a-directory.txt");
    writeFileSync(filePath, "keep me", "utf8");
    const file = runProbe([filePath]);
    expect(file.status).toBe(1);
    expect(file.stderr).toContain("not a directory");
    expect(readFileSync(filePath, "utf8")).toBe("keep me");
  });

  it("refuses a directory with no PG_VERSION instead of initialising it", () => {
    const dataDir = join(makeWorkDir(), "empty");
    mkdirSync(dataDir, { recursive: true });

    const result = runProbe([dataDir]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("no PG_VERSION");
    expect(readdirSync(dataDir)).toEqual([]);
  });

  it("refuses a legacy PostgreSQL directory before opening it", () => {
    const dataDir = join(makeWorkDir(), "legacy");
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(dataDir, "PG_VERSION"), "17\n", "utf8");

    const result = runProbe([dataDir]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("PostgreSQL 17");
    expect(result.stderr).toContain("Refusing to probe");
    expect(readdirSync(dataDir)).toEqual(["PG_VERSION"]);
  });

  it("refuses an incompatible engine marker before opening it", () => {
    const dataDir = join(makeWorkDir(), "marker");
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(dataDir, "PG_VERSION"), "18\n", "utf8");
    writeFileSync(
      join(dataDir, ".mitch-dojo-db.json"),
      JSON.stringify({
        schemaVersion: 1,
        engine: "0.4.6",
        postgresMajor: 18,
      }),
      "utf8",
    );

    const result = runProbe([dataDir]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("engine marker");
    expect(result.stderr).toContain("PGlite 0.4.6");
    expect(readdirSync(dataDir).sort()).toEqual([
      ".mitch-dojo-db.json",
      "PG_VERSION",
    ]);
  });

  it("refuses while a dev server may be holding the directory", async () => {
    const dataDir = join(makeWorkDir(), "serving");
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(join(dataDir, "PG_VERSION"), "18\n", "utf8");
    const serving = await listenHealth();
    try {
      const result = runProbe([dataDir], serving.url);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Refusing to open the PGlite data directory",
      );
      expect(readdirSync(dataDir)).toEqual(["PG_VERSION"]);
    } finally {
      await closeServer(serving.server);
    }
  });

  it("opens a matching PostgreSQL 18 database", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const dataDir = join(makeWorkDir(), "valid");
    mkdirSync(dataDir, { recursive: true });
    const db = new PGlite(dataDir);
    await db.exec(
      "CREATE TABLE probe_check (id integer); INSERT INTO probe_check VALUES (1);",
    );
    await db.close();
    writeFileSync(
      join(dataDir, ".mitch-dojo-db.json"),
      `${JSON.stringify(
        {
          schemaVersion: 1,
          engine: readInstalledEngineVersion(),
          postgresMajor: 18,
          database: "postgres",
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    const result = runProbe([dataDir]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("open ok:");
  });
});
