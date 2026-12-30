import { describe, expect, it } from "vitest";

import { mapSsoProfileClaims } from "./sso-profile";

describe("mapSsoProfileClaims", () => {
  it("maps Google's email_verified claim", () => {
    expect(
      mapSsoProfileClaims(
        { sub: "g1", email: "a@example.com", email_verified: true },
        "google",
      ),
    ).toMatchObject({ id: "g1", email: "a@example.com", emailVerified: true });
    expect(
      mapSsoProfileClaims(
        { sub: "g2", email: "b@example.com", email_verified: false },
        "google",
      ).emailVerified,
    ).toBe(false);
    expect(
      mapSsoProfileClaims({ sub: "g3", email: "c@example.com" }, "google")
        .emailVerified,
    ).toBeUndefined();
  });

  it("maps Entra ID's xms_edov claim when email_verified is absent", () => {
    expect(
      mapSsoProfileClaims(
        {
          sub: "e1",
          email: "owner@example.com",
          preferred_username: "owner@example.com",
          xms_edov: true,
        },
        "entraId",
      ),
    ).toMatchObject({
      id: "e1",
      email: "owner@example.com",
      name: "owner@example.com",
      emailVerified: true,
    });
    expect(
      mapSsoProfileClaims(
        { sub: "e2", email: "other@example.com", xms_edov: false },
        "entraId",
      ).emailVerified,
    ).toBe(false);
    expect(
      mapSsoProfileClaims({ sub: "e3", email: "none@example.com" }, "entraId")
        .emailVerified,
    ).toBe(false);
  });

  it("prefers an explicit email_verified boolean and handles OIDC omission", () => {
    expect(
      mapSsoProfileClaims({ email_verified: false, xms_edov: true }, "entraId")
        .emailVerified,
    ).toBe(false);
    expect(
      mapSsoProfileClaims(
        { sub: "o1", email: "oidc@example.com", email_verified: true },
        "oidc",
      ).emailVerified,
    ).toBe(true);
    expect(
      mapSsoProfileClaims({ sub: "o2", email: "oidc@example.com" }, "oidc")
        .emailVerified,
    ).toBeUndefined();
  });
});
