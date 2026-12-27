import { describe, expect, it } from "vitest";

import {
  filterStaffAccounts,
  parseStaffStatusFilter,
  summarizeStaffAccounts,
} from "./admin-users";

const USERS = [
  {
    name: "Aiko Tanaka",
    email: "aiko@example.com",
    disabled: false,
    roleId: "r-admin",
    roleName: "Admin",
  },
  {
    name: "Elena Rossi",
    email: "elena@example.com",
    disabled: false,
    roleId: "r-front",
    roleName: "Front Desk",
  },
  {
    name: "Sam Whitfield",
    email: "sam@example.com",
    disabled: true,
    roleId: "r-viewer",
    roleName: "Viewer",
  },
];

describe("parseStaffStatusFilter", () => {
  it("accepts only ACTIVE and DISABLED", () => {
    expect(parseStaffStatusFilter("ACTIVE")).toBe("ACTIVE");
    expect(parseStaffStatusFilter("DISABLED")).toBe("DISABLED");
    expect(parseStaffStatusFilter("BOGUS")).toBe("");
    expect(parseStaffStatusFilter(undefined)).toBe("");
  });
});

describe("filterStaffAccounts", () => {
  it("filters by status and search query", () => {
    expect(
      filterStaffAccounts(USERS, { query: "", status: "ACTIVE" }).map(
        (user) => user.name,
      ),
    ).toEqual(["Aiko Tanaka", "Elena Rossi"]);
    expect(
      filterStaffAccounts(USERS, { query: "", status: "DISABLED" }).map(
        (user) => user.name,
      ),
    ).toEqual(["Sam Whitfield"]);
    expect(
      filterStaffAccounts(USERS, { query: "ELENA", status: "" }).map(
        (user) => user.name,
      ),
    ).toEqual(["Elena Rossi"]);
  });
});

describe("summarizeStaffAccounts", () => {
  it("counts active, disabled, and distinct roles in use", () => {
    const summary = summarizeStaffAccounts(USERS);
    expect(summary).toEqual({
      total: 3,
      active: 2,
      disabled: 1,
      rolesInUse: 3,
      roleNames: ["Admin", "Front Desk", "Viewer"],
    });
  });
});
