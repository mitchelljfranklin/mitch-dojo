import { describe, expect, it } from "vitest";

import {
  buildSafeDiagnostics,
  evaluateHealth,
  type HealthInputs,
} from "./checks";

const healthy: HealthInputs = {
  databaseConnected: true,
  storageProvider: "local",
  storageConfigured: true,
  storageWritable: true,
  smtpConfigured: true,
  appUrlIsLoopback: false,
  schedulerEnabled: true,
  schedulerLastRun: "2026-12-27T10:00:00.000Z",
  schedulerNow: "2026-12-27T10:04:00.000Z",
  timezone: "Australia/Brisbane",
  authSecretPresent: true,
  appEncryptionKeyPresent: true,
  cronSecretPresent: true,
  cronSecretStrong: true,
  ssoEnabled: false,
};

describe("evaluateHealth", () => {
  it("reports everything ok for a healthy deployment", () => {
    const result = evaluateHealth(healthy);
    expect(result.overall).toBe("ok");
    expect(result.warningCount).toBe(0);
    expect(result.errorCount).toBe(0);
    expect(result.checks.map((check) => check.id)).toEqual([
      "application",
      "database",
      "storage",
      "email",
      "scheduler",
      "auth",
    ]);
  });

  it("flags database and storage failures as errors", () => {
    const result = evaluateHealth({
      ...healthy,
      databaseConnected: false,
      storageWritable: false,
    });
    expect(result.overall).toBe("error");
    expect(result.checks.find((check) => check.id === "database")?.status).toBe(
      "error",
    );
    expect(result.checks.find((check) => check.id === "storage")).toMatchObject(
      { status: "error", codes: ["local", "notWritable"] },
    );
  });

  it("requires cloud storage configuration", () => {
    const result = evaluateHealth({
      ...healthy,
      storageProvider: "s3",
      storageConfigured: false,
    });
    expect(result.checks.find((check) => check.id === "storage")?.status).toBe(
      "error",
    );
  });

  it("warns about unconfigured SMTP or loopback APP_URL", () => {
    expect(
      evaluateHealth({ ...healthy, smtpConfigured: false }).checks.find(
        (check) => check.id === "email",
      ),
    ).toMatchObject({ status: "warning", codes: ["smtpNotConfigured"] });
    expect(
      evaluateHealth({ ...healthy, appUrlIsLoopback: true }).checks.find(
        (check) => check.id === "email",
      ),
    ).toMatchObject({ status: "warning", codes: ["loopbackAppUrl"] });
  });

  it("warns when the scheduler is disabled, stale, never ran, or TZ is unset", () => {
    expect(
      evaluateHealth({ ...healthy, schedulerEnabled: false }).checks.find(
        (check) => check.id === "scheduler",
      ),
    ).toMatchObject({ status: "warning", codes: ["disabled"] });
    expect(
      evaluateHealth({ ...healthy, schedulerLastRun: null }).checks.find(
        (check) => check.id === "scheduler",
      ),
    ).toMatchObject({ status: "warning", codes: ["neverRan"] });
    expect(
      evaluateHealth({
        ...healthy,
        schedulerLastRun: "2026-12-27T09:00:00.000Z",
      }).checks.find((check) => check.id === "scheduler"),
    ).toMatchObject({ status: "warning", codes: ["stale"] });
    expect(
      evaluateHealth({ ...healthy, timezone: null }).checks.find(
        (check) => check.id === "scheduler",
      ),
    ).toMatchObject({
      status: "warning",
      codes: ["running", "timezoneUnset"],
    });
    expect(
      evaluateHealth({
        ...healthy,
        schedulerLastRun: "not-a-date",
      }).checks.find((check) => check.id === "scheduler"),
    ).toMatchObject({ status: "warning", codes: ["stale"] });
  });

  it("errors on missing auth/encryption secrets and warns on cron secret problems", () => {
    expect(
      evaluateHealth({ ...healthy, authSecretPresent: false }).checks.find(
        (check) => check.id === "auth",
      ),
    ).toMatchObject({
      status: "error",
      codes: ["authSecretMissing", "ssoDisabled"],
    });
    const missing = evaluateHealth({
      ...healthy,
      appEncryptionKeyPresent: false,
    });
    expect(missing.checks.find((check) => check.id === "auth")?.status).toBe(
      "error",
    );
    expect(
      evaluateHealth({ ...healthy, cronSecretPresent: false }).checks.find(
        (check) => check.id === "auth",
      ),
    ).toMatchObject({
      status: "warning",
    });
    expect(
      evaluateHealth({ ...healthy, cronSecretStrong: false }).checks.find(
        (check) => check.id === "auth",
      )?.codes,
    ).toContain("cronSecretShort");
  });
});

describe("buildSafeDiagnostics", () => {
  it("includes deployment details and check statuses without secret values", () => {
    const evaluation = evaluateHealth(healthy);
    const diagnostics = buildSafeDiagnostics({
      version: "1.0.0",
      commit: "abc1234",
      buildTime: "2026-12-27T00:00:00.000Z",
      appUrl: "https://dojo.example.com",
      timezone: "Australia/Brisbane",
      databaseProvider: "postgres",
      storageProvider: "local",
      evaluation,
    });
    const serialized = JSON.stringify(diagnostics);
    expect(serialized).toContain("https://dojo.example.com");
    expect(serialized).not.toContain("AUTH_SECRET");
    expect(diagnostics.overall).toBe("ok");
  });
});
