import { describe, expect, it } from "vitest";

import {
  buildLearningSetupChecklist,
  evaluateLearningSetupState,
  summarizeLearningSetup,
  type LearningSetupChecklistInput,
} from "./setup";

const COMPLETE: LearningSetupChecklistInput = {
  hasPublishedContent: true,
  hasHome: true,
  hasPublishedSchedule: true,
  hasLinkedStudent: true,
  smtpConfigured: true,
  hasLearnerAccess: true,
};

function doneMap(input: LearningSetupChecklistInput): Record<string, boolean> {
  return Object.fromEntries(
    buildLearningSetupChecklist(input).map((item) => [item.id, item.done]),
  );
}

describe("buildLearningSetupChecklist", () => {
  it("marks every item done when setup is complete", () => {
    const items = buildLearningSetupChecklist(COMPLETE);
    expect(items).toHaveLength(6);
    expect(Object.values(doneMap(COMPLETE)).every(Boolean)).toBe(true);
  });

  it("reports missing setup steps", () => {
    expect(
      doneMap({
        hasPublishedContent: false,
        hasHome: false,
        hasPublishedSchedule: false,
        hasLinkedStudent: false,
        smtpConfigured: false,
        hasLearnerAccess: false,
      }),
    ).toEqual({
      publishPage: false,
      homePage: false,
      schedulePage: false,
      studentLinks: false,
      smtp: false,
      firstLearner: false,
    });
  });

  it("marks the schedule page as optional and links each step", () => {
    const items = buildLearningSetupChecklist(COMPLETE);
    expect(items.find((item) => item.id === "schedulePage")?.optional).toBe(
      true,
    );
    expect(items.filter((item) => item.optional)).toHaveLength(1);
    expect(
      Object.fromEntries(items.map((item) => [item.id, item.href])),
    ).toEqual({
      publishPage: "/admin/learning#new-page",
      homePage: "/admin/learning#page-tree",
      schedulePage: "/admin/learning#new-page",
      studentLinks: "/students",
      smtp: "/admin/email",
      firstLearner: "/admin/learning/learners",
    });
  });

  it("requires the permissions needed to complete each setup step", () => {
    const permissions = Object.fromEntries(
      buildLearningSetupChecklist(COMPLETE).map((item) => [
        item.id,
        item.permissions,
      ]),
    );
    expect(permissions).toEqual({
      publishPage: ["learning:manage"],
      homePage: ["learning:manage"],
      schedulePage: ["learning:manage"],
      studentLinks: ["students:view", "students:edit"],
      smtp: ["settings:manage"],
      firstLearner: ["learning:view", "learning:invite", "students:view"],
    });
  });
});

describe("summarizeLearningSetup", () => {
  it("excludes the optional schedule from the required progress total", () => {
    const items = buildLearningSetupChecklist({
      ...COMPLETE,
      hasPublishedSchedule: false,
    });
    expect(summarizeLearningSetup(items)).toEqual({
      done: 5,
      total: 5,
      complete: true,
    });
  });

  it("counts only required completed steps and is not complete while work remains", () => {
    const items = buildLearningSetupChecklist({
      ...COMPLETE,
      hasHome: false,
      hasLearnerAccess: false,
    });
    expect(summarizeLearningSetup(items)).toEqual({
      done: 3,
      total: 5,
      complete: false,
    });
  });

  it("treats no required items as not complete so an empty card hides", () => {
    expect(summarizeLearningSetup([])).toEqual({
      done: 0,
      total: 0,
      complete: false,
    });
    const optionalOnly = buildLearningSetupChecklist(COMPLETE).filter(
      (item) => item.optional,
    );
    expect(summarizeLearningSetup(optionalOnly)).toEqual({
      done: 0,
      total: 0,
      complete: false,
    });
  });
});

describe("evaluateLearningSetupState", () => {
  it("treats any positive setup count as done", () => {
    expect(
      evaluateLearningSetupState({
        publishedContent: 1,
        home: 1,
        publishedSchedule: 1,
        linkedStudent: 1,
        activeLearnerAccounts: 0,
        pendingInvites: 1,
      }),
    ).toEqual({
      hasPublishedContent: true,
      hasHome: true,
      hasPublishedSchedule: true,
      hasLinkedStudent: true,
      hasLearnerAccess: true,
    });
  });

  it("reports an empty setup as incomplete", () => {
    expect(
      evaluateLearningSetupState({
        publishedContent: 0,
        home: 0,
        publishedSchedule: 0,
        linkedStudent: 0,
        activeLearnerAccounts: 0,
        pendingInvites: 0,
      }),
    ).toEqual({
      hasPublishedContent: false,
      hasHome: false,
      hasPublishedSchedule: false,
      hasLinkedStudent: false,
      hasLearnerAccess: false,
    });
  });
});
