import "dotenv/config";

import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";

import { updateOperationsSettings } from "@/lib/settings";
import { prisma } from "@/lib/prisma";
import { CHECKIN_TOKEN_FILE, RATE_LIMIT_FILE } from "./state-files";

export async function runGlobalTeardown(rootDir = process.cwd()) {
  const rateLimitPath = join(rootDir, RATE_LIMIT_FILE);
  const checkinTokenPath = join(rootDir, CHECKIN_TOKEN_FILE);

  try {
    // Restore the login throttle that global-setup raised for the run.
    if (existsSync(rateLimitPath)) {
      const original = readFileSync(rateLimitPath, "utf8").trim();
      const originalLimit = Number(original);
      unlinkSync(rateLimitPath);
      if (Number.isFinite(originalLimit) && originalLimit > 0) {
        await updateOperationsSettings({
          loginRateLimitPerMin: originalLimit,
        });
      }
    }
  } finally {
    if (existsSync(checkinTokenPath)) {
      unlinkSync(checkinTokenPath);
    }
    await prisma.$disconnect();
  }
}

export default async function globalTeardown() {
  await runGlobalTeardown();
}
