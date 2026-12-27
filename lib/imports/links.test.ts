import { describe, expect, it } from "vitest";

import { otherImportLinks } from "@/lib/imports/links";
import { PERMISSIONS } from "@/lib/permissions";

describe("otherImportLinks", () => {
  it("only links to imports the actor has permission to run", () => {
    expect(otherImportLinks("students", [PERMISSIONS.STUDENTS_CREATE])).toEqual(
      [],
    );
    expect(
      otherImportLinks("students", [
        PERMISSIONS.STUDENTS_CREATE,
        PERMISSIONS.ATTENDANCE_MARK,
        PERMISSIONS.BELTS_EDIT,
        PERMISSIONS.MEMBERSHIPS_EDIT,
      ]),
    ).toEqual(["attendance", "belts", "memberships"]);
    expect(
      otherImportLinks("belts", [
        PERMISSIONS.BELTS_EDIT,
        PERMISSIONS.STUDENTS_CREATE,
      ]),
    ).toEqual(["students"]);
  });

  it("never includes the current import and ignores unrelated permissions", () => {
    expect(
      otherImportLinks("attendance", [
        PERMISSIONS.ATTENDANCE_MARK,
        PERMISSIONS.ANALYTICS_VIEW,
      ]),
    ).toEqual([]);
  });
});
