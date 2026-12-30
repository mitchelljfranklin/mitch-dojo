import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

function compose(name: string): string {
  return readFileSync(resolve(ROOT, name), "utf8");
}

function serviceBlock(text: string, serviceName: string): string {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${serviceName}:`);
  if (start < 0) {
    throw new Error(`Missing service ${serviceName}`);
  }
  const block: string[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^\S/.test(line) || /^  [A-Za-z0-9_-]+:\s*$/.test(line)) break;
    block.push(line);
  }
  return block.join("\n");
}

describe("production compose safety", () => {
  it("requires database credentials and app secrets instead of repository-known defaults", () => {
    for (const file of ["docker-compose.yml", "docker-compose.pull.yml"]) {
      const text = compose(file);
      expect(text, file).not.toContain("change-me");
      expect(text, file).not.toMatch(/mitch:mitch/);
      expect(text, file).not.toMatch(/POSTGRES_PASSWORD:\s*mitch/);
      expect(text, file).toMatch(
        /^\s*POSTGRES_PASSWORD:\s*"\$\{POSTGRES_PASSWORD:\?/m,
      );
      expect(text, file).toMatch(
        /^\s*DATABASE_URL:.*\$\{POSTGRES_PASSWORD:\?/m,
      );
      expect(text, file).toMatch(/^\s*AUTH_SECRET:\s*"\$\{AUTH_SECRET:\?/m);
      expect(text, file).toMatch(
        /^\s*APP_ENCRYPTION_KEY:\s*"\$\{APP_ENCRYPTION_KEY:\?/m,
      );
      expect(text, file).toMatch(/^\s*CRON_SECRET:\s*"\$\{CRON_SECRET:\?/m);
    }
  });

  it("does not publish the production Postgres port to the host", () => {
    for (const file of ["docker-compose.yml", "docker-compose.pull.yml"]) {
      const text = compose(file);
      const db = serviceBlock(text, "db");
      expect(db, file).not.toMatch(/^\s*ports:/m);
      expect(text, file).not.toMatch(/^\s*-\s*[^\n]*5432/m);
    }
  });

  it("requires app secrets in the lite compose files", () => {
    for (const file of [
      "docker-compose.lite.yml",
      "docker-compose.lite-pull.yml",
    ]) {
      const text = compose(file);
      expect(text, file).not.toContain("change-me");
      expect(text, file).toMatch(/^\s*AUTH_SECRET:\s*"\$\{AUTH_SECRET:\?/m);
      expect(text, file).toMatch(
        /^\s*APP_ENCRYPTION_KEY:\s*"\$\{APP_ENCRYPTION_KEY:\?/m,
      );
      expect(text, file).toMatch(/^\s*CRON_SECRET:\s*"\$\{CRON_SECRET:\?/m);
    }
  });

  it("binds the dev-only Postgres to localhost", () => {
    expect(compose("docker-compose.db-only.yml")).toMatch(
      /127\.0\.0\.1:5432:5432/,
    );
  });
});
