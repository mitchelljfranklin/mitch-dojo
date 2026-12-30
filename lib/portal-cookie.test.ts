import { describe, expect, it } from "vitest";

import { portalCookieSecure } from "./portal-cookie";

describe("portalCookieSecure", () => {
  it("derives the Secure flag from APP_URL, not NODE_ENV", () => {
    expect(portalCookieSecure("https://dojo.example.test")).toBe(true);
    expect(portalCookieSecure("http://localhost:3000")).toBe(false);
  });
});
