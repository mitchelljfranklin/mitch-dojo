import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { env } from "@/lib/env";
import { decryptSecret, encryptSecret, hashWithSecret } from "./crypto";

describe("secret encryption", () => {
  it("round-trips secrets including empty and unicode values", () => {
    for (const value of [
      "smtp-password",
      "",
      "pässwörd-✓-秘密",
      "x".repeat(4096),
    ]) {
      expect(decryptSecret(encryptSecret(value))).toBe(value);
    }
  });

  it("uses a fresh IV so the same plaintext encrypts differently", () => {
    const first = encryptSecret("same-secret");
    const second = encryptSecret("same-secret");
    expect(first).not.toBe(second);
    expect(decryptSecret(first)).toBe("same-secret");
    expect(decryptSecret(second)).toBe("same-secret");
  });

  it("rejects malformed and tampered payloads", () => {
    const payload = encryptSecret("sensitive");
    for (const malformed of [
      "",
      "not-a-payload",
      "iv:tag",
      "iv::cipher",
      ":tag:cipher",
      `${payload}:extra`,
    ]) {
      expect(() => decryptSecret(malformed)).toThrow(
        "Invalid encrypted payload",
      );
    }

    const parts = payload.split(":");
    for (const partIndex of [0, 1, 2]) {
      const tampered = [...parts];
      const bytes = Buffer.from(tampered[partIndex]!, "base64");
      if (bytes.length === 0) continue;
      bytes[0] = bytes[0]! ^ 0xff;
      tampered[partIndex] = bytes.toString("base64");
      expect(() => decryptSecret(tampered.join(":"))).toThrow();
    }
  });
});

describe("hashWithSecret", () => {
  it("is deterministic, secret-keyed and hex encoded", () => {
    const first = hashWithSecret("value");
    const expected = createHmac("sha256", env.AUTH_SECRET)
      .update("value")
      .digest("hex");
    expect(first).toBe(expected);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(hashWithSecret("value")).toBe(first);
    expect(hashWithSecret("other-value")).not.toBe(first);
    const plain = createHash("sha256").update("value").digest("hex");
    expect(first).not.toBe(plain);
  });
});
