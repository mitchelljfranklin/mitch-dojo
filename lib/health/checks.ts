export type HealthStatus = "ok" | "warning" | "error";

export type HealthCheckId =
  "application" | "database" | "storage" | "email" | "scheduler" | "auth";

export type HealthInputs = {
  databaseConnected: boolean;
  storageProvider: "local" | "s3" | "azure";
  storageConfigured: boolean;
  storageWritable: boolean;
  smtpConfigured: boolean;
  appUrlIsLoopback: boolean;
  schedulerEnabled: boolean;
  schedulerLastRun: string | null;
  schedulerNow: string;
  timezone: string | null;
  authSecretPresent: boolean;
  appEncryptionKeyPresent: boolean;
  cronSecretPresent: boolean;
  cronSecretStrong: boolean;
  ssoEnabled: boolean;
};

export type HealthCheckResult = {
  id: HealthCheckId;
  status: HealthStatus;
  codes: string[];
};

export type HealthEvaluation = {
  overall: HealthStatus;
  checks: HealthCheckResult[];
  warningCount: number;
  errorCount: number;
};

export const SCHEDULER_STALE_MS = 15 * 60 * 1000;

function worstStatus(statuses: readonly HealthStatus[]): HealthStatus {
  if (statuses.includes("error")) return "error";
  if (statuses.includes("warning")) return "warning";
  return "ok";
}

export function evaluateHealth(inputs: HealthInputs): HealthEvaluation {
  const checks: HealthCheckResult[] = [];

  checks.push({ id: "application", status: "ok", codes: ["running"] });

  checks.push({
    id: "database",
    status: inputs.databaseConnected ? "ok" : "error",
    codes: [inputs.databaseConnected ? "connected" : "connectionError"],
  });

  const storageCodes: string[] = [inputs.storageProvider];
  let storageStatus: HealthStatus = "ok";
  if (inputs.storageProvider === "local") {
    if (!inputs.storageWritable) {
      storageStatus = "error";
      storageCodes.push("notWritable");
    } else {
      storageCodes.push("writable");
    }
  } else if (!inputs.storageConfigured) {
    storageStatus = "error";
    storageCodes.push("notConfigured");
  } else {
    storageCodes.push("configured");
  }
  checks.push({ id: "storage", status: storageStatus, codes: storageCodes });

  const emailCodes: string[] = [];
  if (!inputs.smtpConfigured) emailCodes.push("smtpNotConfigured");
  if (inputs.appUrlIsLoopback) emailCodes.push("loopbackAppUrl");
  if (emailCodes.length === 0) emailCodes.push("configured");
  checks.push({
    id: "email",
    status: emailCodes.includes("configured") ? "ok" : "warning",
    codes: emailCodes,
  });

  const schedulerCodes: string[] = [];
  if (!inputs.schedulerEnabled) {
    schedulerCodes.push("disabled");
  } else if (!inputs.schedulerLastRun) {
    schedulerCodes.push("neverRan");
  } else {
    const lastRunMs = Date.parse(inputs.schedulerLastRun);
    const nowMs = Date.parse(inputs.schedulerNow);
    if (
      Number.isNaN(lastRunMs) ||
      (!Number.isNaN(nowMs) && nowMs - lastRunMs > SCHEDULER_STALE_MS)
    ) {
      schedulerCodes.push("stale");
    } else {
      schedulerCodes.push("running");
    }
  }
  if (!inputs.timezone) schedulerCodes.push("timezoneUnset");
  checks.push({
    id: "scheduler",
    status:
      schedulerCodes.includes("running") && schedulerCodes.length === 1
        ? "ok"
        : "warning",
    codes: schedulerCodes,
  });

  const authCodes: string[] = [];
  if (!inputs.authSecretPresent) authCodes.push("authSecretMissing");
  if (!inputs.appEncryptionKeyPresent) authCodes.push("encryptionKeyMissing");
  let authStatus: HealthStatus = "ok";
  if (authCodes.length > 0) {
    authStatus = "error";
  } else {
    authCodes.push("secretsPresent");
  }
  if (!inputs.cronSecretPresent) {
    authCodes.push("cronSecretMissing");
    if (authStatus === "ok") authStatus = "warning";
  } else if (!inputs.cronSecretStrong) {
    authCodes.push("cronSecretShort");
    if (authStatus === "ok") authStatus = "warning";
  }
  authCodes.push(inputs.ssoEnabled ? "ssoEnabled" : "ssoDisabled");
  checks.push({ id: "auth", status: authStatus, codes: authCodes });

  const errorCount = checks.filter((check) => check.status === "error").length;
  const warningCount = checks.filter(
    (check) => check.status === "warning",
  ).length;

  return {
    overall: worstStatus(checks.map((check) => check.status)),
    checks,
    warningCount,
    errorCount,
  };
}

export function buildSafeDiagnostics(input: {
  version: string;
  commit: string;
  buildTime: string;
  appUrl: string;
  timezone: string | null;
  databaseProvider: string;
  storageProvider: string;
  evaluation: HealthEvaluation;
}): Record<string, unknown> {
  return {
    version: input.version,
    commit: input.commit,
    buildTime: input.buildTime,
    appUrl: input.appUrl,
    timezone: input.timezone ?? "UTC",
    databaseProvider: input.databaseProvider,
    storageProvider: input.storageProvider,
    overall: input.evaluation.overall,
    checks: input.evaluation.checks.map((check) => ({
      id: check.id,
      status: check.status,
      codes: check.codes,
    })),
  };
}
