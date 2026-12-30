import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateOperationsSettings: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  updateOperationsSettings: mocks.updateOperationsSettings,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $disconnect: mocks.disconnect },
}));

import { runGlobalTeardown } from "../e2e/global-teardown";
import { CHECKIN_TOKEN_FILE, RATE_LIMIT_FILE } from "../e2e/state-files";

const ROOT = resolve(import.meta.dirname, "..");
const workDirs: string[] = [];

beforeEach(() => {
  mocks.updateOperationsSettings.mockReset();
  mocks.disconnect.mockReset();
});

afterAll(() => {
  for (const dir of workDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("e2e state hygiene", () => {
  it("ignores generated e2e state files", () => {
    const patterns = readFileSync(join(ROOT, ".gitignore"), "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim());
    expect(patterns).toContain("/e2e/.checkin-token");
    expect(patterns).toContain("/e2e/.ratelimit-original");
  });

  it("removes generated state files during global teardown", async () => {
    const root = mkdtempSync(join(tmpdir(), "e2e-state-"));
    workDirs.push(root);
    mkdirSync(join(root, "e2e"), { recursive: true });
    const rateLimitPath = join(root, RATE_LIMIT_FILE);
    const checkinTokenPath = join(root, CHECKIN_TOKEN_FILE);
    writeFileSync(rateLimitPath, "25\n", "utf8");
    writeFileSync(checkinTokenPath, "token-value", "utf8");

    await runGlobalTeardown(root);

    expect(existsSync(rateLimitPath)).toBe(false);
    expect(existsSync(checkinTokenPath)).toBe(false);
    expect(mocks.updateOperationsSettings).toHaveBeenCalledWith({
      loginRateLimitPerMin: 25,
    });
    expect(mocks.disconnect).toHaveBeenCalledOnce();
  });

  it("still removes stale state files when the rate limit file is absent", async () => {
    const root = mkdtempSync(join(tmpdir(), "e2e-state-"));
    workDirs.push(root);
    mkdirSync(join(root, "e2e"), { recursive: true });
    const checkinTokenPath = join(root, CHECKIN_TOKEN_FILE);
    writeFileSync(checkinTokenPath, "stale-token", "utf8");

    await runGlobalTeardown(root);

    expect(existsSync(checkinTokenPath)).toBe(false);
    expect(mocks.updateOperationsSettings).not.toHaveBeenCalled();
    expect(mocks.disconnect).toHaveBeenCalledOnce();
  });
});
