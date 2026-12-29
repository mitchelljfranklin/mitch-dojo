import { describe, expect, it } from "vitest";

import { buildSetupChecklist, type SetupChecklistInput } from "./admin-home";

const COMPLETE: SetupChecklistInput = {
  organizationName: "Sakura Martial Arts",
  supportEmail: "hello@sakura.test",
  bookingHeadline: "Book a free trial class",
  bookingDescription: "Try a class this week.",
  enabledAgreementCount: 2,
  smtpConfigured: true,
  activeVerificationTypeCount: 3,
  learningHomePublished: true,
};

function doneMap(input: SetupChecklistInput): Record<string, boolean> {
  return Object.fromEntries(
    buildSetupChecklist(input).map((item) => [item.id, item.done]),
  );
}

describe("buildSetupChecklist", () => {
  it("marks every item done when all setup inputs are present", () => {
    expect(Object.values(doneMap(COMPLETE)).every(Boolean)).toBe(true);
    expect(buildSetupChecklist(COMPLETE)).toHaveLength(6);
  });

  it("marks missing school details, booking copy, agreements, SMTP and learning home", () => {
    const done = doneMap({
      ...COMPLETE,
      supportEmail: " ",
      bookingDescription: "",
      enabledAgreementCount: 0,
      smtpConfigured: false,
      activeVerificationTypeCount: 0,
      learningHomePublished: false,
    });
    expect(done).toEqual({
      school: false,
      booking: false,
      agreements: false,
      smtp: false,
      verifications: false,
      learningHome: false,
    });
  });

  it("omits the learning step when learning content is disabled", () => {
    const items = buildSetupChecklist({
      ...COMPLETE,
      learningEnabled: false,
    });
    expect(items.map((item) => item.id)).not.toContain("learningHome");
  });

  it("links each item to its admin section", () => {
    const hrefs = Object.fromEntries(
      buildSetupChecklist(COMPLETE).map((item) => [item.id, item.href]),
    );
    expect(hrefs).toEqual({
      school: "/admin/general",
      booking: "/admin/appearance",
      agreements: "/admin/documents",
      smtp: "/admin/email",
      verifications: "/admin/verifications",
      learningHome: "/admin/learning",
    });
  });
});
