import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { rateLimit, resetRateLimitStore } from "./rate-limit";

describe("rateLimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    resetRateLimitStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to the limit within a 60s sliding window", () => {
    expect(rateLimit("login", "ip", 2)).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(rateLimit("login", "ip", 2)).toBe(true);
    expect(rateLimit("login", "ip", 2)).toBe(false);
  });

  it("frees one slot as the oldest timestamp leaves the sliding window", () => {
    expect(rateLimit("login", "ip", 2)).toBe(true);
    vi.advanceTimersByTime(40_000);
    expect(rateLimit("login", "ip", 2)).toBe(true);

    // Fixed-window would have reset completely at 60s; sliding keeps the
    // second timestamp in the window, so only one slot opens at 61s.
    vi.advanceTimersByTime(21_000);
    expect(rateLimit("login", "ip", 2)).toBe(true);
    expect(rateLimit("login", "ip", 2)).toBe(false);
  });

  it("tracks namespaces and identifiers independently", () => {
    expect(rateLimit("login", "ip-a", 1)).toBe(true);
    expect(rateLimit("login", "ip-a", 1)).toBe(false);
    expect(rateLimit("login", "ip-b", 1)).toBe(true);
    expect(rateLimit("reset", "ip-a", 1)).toBe(true);
  });
});
