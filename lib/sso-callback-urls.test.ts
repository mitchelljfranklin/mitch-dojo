import { describe, expect, it } from "vitest";

import { buildSsoCallbackUrls } from "./sso-callback-urls";

describe("buildSsoCallbackUrls", () => {
  it("builds staff and learner callback URLs for every provider", () => {
    expect(buildSsoCallbackUrls("https://dojo.example.com")).toEqual({
      entra: {
        staff: "https://dojo.example.com/api/auth/callback/microsoft-entra-id",
        learner:
          "https://dojo.example.com/api/learner-auth/callback/microsoft-entra-id",
      },
      google: {
        staff: "https://dojo.example.com/api/auth/callback/google",
        learner: "https://dojo.example.com/api/learner-auth/callback/google",
      },
      oidc: {
        staff: "https://dojo.example.com/api/auth/callback/oidc",
        learner: "https://dojo.example.com/api/learner-auth/callback/oidc",
      },
    });
  });

  it("trims trailing slashes from the app URL", () => {
    expect(buildSsoCallbackUrls("https://dojo.example.com/").google.staff).toBe(
      "https://dojo.example.com/api/auth/callback/google",
    );
  });
});
