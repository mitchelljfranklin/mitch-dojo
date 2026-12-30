import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runScheduledJobs: vi.fn(),
  getCronSettings: vi.fn(),
}));

vi.mock("@/lib/cron/run-jobs", () => ({
  runScheduledJobs: mocks.runScheduledJobs,
}));
vi.mock("@/lib/settings", () => ({
  getCronSettings: mocks.getCronSettings,
}));

import { runScheduledJobsOnce } from "./scheduler";

beforeEach(() => {
  mocks.runScheduledJobs.mockReset();
  mocks.getCronSettings.mockReset();
});

describe("runScheduledJobsOnce", () => {
  it("skips an overlapping run while a job is in progress", async () => {
    let release!: (value: { generatedSessions: number }) => void;
    mocks.runScheduledJobs.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const first = runScheduledJobsOnce();
    await expect(runScheduledJobsOnce()).resolves.toBeNull();
    const result = { generatedSessions: 1 };
    release(result);
    await expect(first).resolves.toBe(result);
    expect(mocks.runScheduledJobs).toHaveBeenCalledTimes(1);
  });

  it("releases the lock after a failed run", async () => {
    mocks.runScheduledJobs.mockRejectedValueOnce(new Error("database down"));
    await expect(runScheduledJobsOnce()).rejects.toThrow("database down");

    mocks.runScheduledJobs.mockResolvedValueOnce({ generatedSessions: 2 });
    await expect(runScheduledJobsOnce()).resolves.toEqual({
      generatedSessions: 2,
    });
  });

  it("allows sequential runs to complete normally", async () => {
    mocks.runScheduledJobs.mockResolvedValueOnce({ generatedInvoices: 3 });
    await expect(runScheduledJobsOnce()).resolves.toEqual({
      generatedInvoices: 3,
    });
    mocks.runScheduledJobs.mockResolvedValueOnce({ campaignsSent: 4 });
    await expect(runScheduledJobsOnce()).resolves.toEqual({ campaignsSent: 4 });
  });
});
