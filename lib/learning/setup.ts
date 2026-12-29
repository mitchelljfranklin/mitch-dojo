import { PERMISSIONS, type Permission } from "@/lib/permissions";

export type LearningSetupChecklistId =
  | "publishPage"
  | "homePage"
  | "schedulePage"
  | "studentLinks"
  | "smtp"
  | "firstLearner";

export type LearningSetupChecklistItem = {
  id: LearningSetupChecklistId;
  done: boolean;
  href: string;
  permissions: Permission[];
  optional?: boolean;
};

export type LearningSetupChecklistInput = {
  hasPublishedContent: boolean;
  hasHome: boolean;
  hasPublishedSchedule: boolean;
  hasLinkedStudent: boolean;
  smtpConfigured: boolean;
  hasLearnerAccess: boolean;
};

export function buildLearningSetupChecklist(
  input: LearningSetupChecklistInput,
): LearningSetupChecklistItem[] {
  return [
    {
      id: "publishPage",
      done: input.hasPublishedContent,
      href: "/admin/learning#new-page",
      permissions: [PERMISSIONS.LEARNING_MANAGE],
    },
    {
      id: "homePage",
      done: input.hasHome,
      href: "/admin/learning#page-tree",
      permissions: [PERMISSIONS.LEARNING_MANAGE],
    },
    {
      id: "schedulePage",
      done: input.hasPublishedSchedule,
      href: "/admin/learning#new-page",
      permissions: [PERMISSIONS.LEARNING_MANAGE],
      optional: true,
    },
    {
      id: "studentLinks",
      done: input.hasLinkedStudent,
      href: "/students",
      permissions: [PERMISSIONS.STUDENTS_VIEW, PERMISSIONS.STUDENTS_EDIT],
    },
    {
      id: "smtp",
      done: input.smtpConfigured,
      href: "/admin/email",
      permissions: [PERMISSIONS.SETTINGS_MANAGE],
    },
    {
      id: "firstLearner",
      done: input.hasLearnerAccess,
      href: "/admin/learning/learners",
      permissions: [
        PERMISSIONS.LEARNING_VIEW,
        PERMISSIONS.LEARNING_INVITE,
        PERMISSIONS.STUDENTS_VIEW,
      ],
    },
  ];
}

export type LearningSetupProgress = {
  done: number;
  total: number;
  complete: boolean;
};

export function summarizeLearningSetup(
  items: readonly LearningSetupChecklistItem[],
): LearningSetupProgress {
  const required = items.filter((item) => !item.optional);
  const done = required.filter((item) => item.done).length;
  return {
    done,
    total: required.length,
    complete: required.length > 0 && done === required.length,
  };
}

export type LearningSetupState = {
  hasPublishedContent: boolean;
  hasHome: boolean;
  hasPublishedSchedule: boolean;
  hasLinkedStudent: boolean;
  hasLearnerAccess: boolean;
};

export type LearningSetupCounts = {
  publishedContent: number;
  home: number;
  publishedSchedule: number;
  linkedStudent: number;
  activeLearnerAccounts: number;
  pendingInvites: number;
};

export function evaluateLearningSetupState(
  counts: LearningSetupCounts,
): LearningSetupState {
  return {
    hasPublishedContent: counts.publishedContent > 0,
    hasHome: counts.home > 0,
    hasPublishedSchedule: counts.publishedSchedule > 0,
    hasLinkedStudent: counts.linkedStudent > 0,
    hasLearnerAccess:
      counts.activeLearnerAccounts > 0 || counts.pendingInvites > 0,
  };
}
