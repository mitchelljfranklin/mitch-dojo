import { describe, expect, it } from "vitest";

import { parseLearnerNext } from "./next";

describe("parseLearnerNext", () => {
  it("accepts learned and portal return paths with query strings", () => {
    expect(parseLearnerNext("/learn")).toBe("/learn");
    expect(parseLearnerNext("/learn/account")).toBe("/learn/account");
    expect(parseLearnerNext("/portal?tab=billing")).toBe("/portal?tab=billing");
    expect(parseLearnerNext("/portal/welcome?token=abc")).toBe(
      "/portal/welcome?token=abc",
    );
  });

  it("rejects login screens and external or unsupported targets", () => {
    expect(parseLearnerNext("/learn/login")).toBeNull();
    expect(parseLearnerNext("/learn/login?error=magic")).toBeNull();
    expect(parseLearnerNext("/learn/login/")).toBeNull();
    expect(parseLearnerNext("/portal/sign-in")).toBeNull();
    expect(parseLearnerNext("/portal/sign-in?next=/portal")).toBeNull();
    expect(parseLearnerNext("/portal/sign-in/extra")).toBeNull();
    expect(parseLearnerNext("//evil.example/learn")).toBeNull();
    expect(parseLearnerNext("https://evil.example/learn")).toBeNull();
    expect(parseLearnerNext("/book")).toBeNull();
    expect(parseLearnerNext("")).toBeNull();
    expect(parseLearnerNext(undefined)).toBeNull();
  });

  it("rejects traversal, encoded traversal, and false prefix matches", () => {
    for (const value of [
      "/learn-evil",
      "/learner/account",
      "/portalfoo",
      "/portal/../admin",
      "/learn/account/../login",
      "/portal/%2e%2e/admin",
      "/portal/./account",
      "/learn//evil",
      "/learn\\evil",
      "learn/account",
      "https://learner.invalid/learn",
      "/learn/%6cogin",
      "/portal/%73ign-in",
      "/learn/%00/account",
      "/learn/%0a/account",
    ]) {
      expect(parseLearnerNext(value), value).toBeNull();
    }
  });

  it("preserves normal query strings containing slashes", () => {
    expect(parseLearnerNext("/portal?next=https://example.com")).toBe(
      "/portal?next=https://example.com",
    );
  });
});
