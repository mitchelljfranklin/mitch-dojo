import { describe, expect, it } from "vitest";

import {
  getAuditActionLabel,
  getAuditEntityLabel,
  getAuditUserLabel,
} from "./audit-labels";
import { AUDIT_ACTION_LABELS } from "./db/audit-types";

type Translate = ((
  key: string,
  values?: Record<string, string | number>,
) => string) & {
  has: (key: string) => boolean;
};

function makeTranslate(messages: Record<string, string>): Translate {
  const translate = (key: string, values?: Record<string, string | number>) => {
    const template = messages[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
      String(values?.[name] ?? `{${name}}`),
    );
  };
  return Object.assign(translate, {
    has: (key: string) => key in messages,
  });
}

describe("audit labels", () => {
  it("uses translated action labels and falls back to the built-in label", () => {
    const translate = makeTranslate({
      "actions.VOID_INVOICE": "Invoice voided",
    });
    expect(getAuditActionLabel("VOID_INVOICE", translate)).toBe(
      "Invoice voided",
    );
    expect(getAuditActionLabel("UPDATE_LEARNING_PAGE", translate)).toBe(
      AUDIT_ACTION_LABELS.UPDATE_LEARNING_PAGE,
    );
  });

  it("labels system actors, deleted users and named users distinctly", () => {
    const translate = makeTranslate({
      systemUser: "System",
      deletedUser: "Deleted user",
    });
    expect(
      getAuditUserLabel(
        { user: { id: "staff-1", name: "Staff" }, systemActor: false },
        translate,
      ),
    ).toBe("Staff");
    expect(
      getAuditUserLabel(
        { user: { id: "", name: "" }, systemActor: true },
        translate,
      ),
    ).toBe("System");
    expect(
      getAuditUserLabel(
        { user: { id: "", name: "" }, systemActor: false },
        translate,
      ),
    ).toBe("Deleted user");
  });

  it("formats setting aliases, deleted records and operational labels", () => {
    const translate = makeTranslate({
      "settings.agreement": "Agreement documents",
      "settings.emailTemplatesReset": "Reset email templates",
      deleted: "Deleted",
      "operational.agreementReminders": "Agreement reminders",
      "operational.bulkStudentStatus": "{count} students set to {status}",
      "operational.bulkStudentDisciplines": "{count} students — {disciplines}",
      "operational.disciplinesUpdated": "disciplines updated",
      "operational.studentStatus.ACTIVE": "Active",
      "operational.bulkEnrollment": "{count} enrollments",
      "operational.generatedInvoices": "{count} invoices generated",
    });
    expect(
      getAuditEntityLabel(
        {
          entityType: "Setting",
          entityId: "agreement.one",
          entityName: "Agreement one",
          meta: null,
        },
        translate,
      ),
    ).toBe("Agreement documents");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Setting",
          entityId: "email-templates.reset",
          entityName: "Email-templates.reset",
          meta: null,
        },
        translate,
      ),
    ).toBe("Reset email templates");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Student",
          entityId: "missing",
          entityName: null,
          meta: null,
        },
        translate,
      ),
    ).toBe("Deleted");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Course",
          entityId: null,
          entityName: null,
          meta: null,
        },
        translate,
      ),
    ).toBe("Course");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Compliance",
          entityId: null,
          entityName: null,
          meta: {
            operational: "agreementReminders",
            sent: 1,
          },
        },
        translate,
      ),
    ).toBe("Agreement reminders");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Student",
          entityId: null,
          entityName: null,
          meta: {
            operational: "bulkStudentStatus",
            count: 2,
            status: "ACTIVE",
          },
        },
        translate,
      ),
    ).toBe("2 students set to Active");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Student",
          entityId: "bulk",
          entityName: null,
          meta: {
            count: 2,
            status: "ACTIVE",
            ids: ["s1", "s2"],
          },
        },
        translate,
      ),
    ).toBe("2 students set to Active");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Student",
          entityId: null,
          entityName: null,
          meta: {
            operational: "bulkStudentDisciplines",
            count: 1,
            disciplineNames: ["Karate", "Jujitsu"],
          },
        },
        translate,
      ),
    ).toBe("1 students — Karate, Jujitsu");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Student",
          entityId: "bulk",
          entityName: null,
          meta: {
            count: 1,
            disciplines: ["disc-1"],
            ids: ["s1"],
          },
        },
        translate,
      ),
    ).toBe("1 students — disciplines updated");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Enrollment",
          entityId: "bulk",
          entityName: null,
          meta: { planId: "p1", count: 3, ids: ["s1", "s2", "s3"] },
        },
        translate,
      ),
    ).toBe("3 enrollments");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Invoice",
          entityId: "4 invoice(s)",
          entityName: null,
          meta: { skipped: 0, reason: null },
        },
        translate,
      ),
    ).toBe("4 invoices generated");
    expect(
      getAuditEntityLabel(
        {
          entityType: "Invoice",
          entityId: null,
          entityName: null,
          meta: { generated: 2, operational: "generatedInvoices" },
        },
        translate,
      ),
    ).toBe("2 invoices generated");
    expect(
      getAuditEntityLabel(
        {
          entityType: null,
          entityId: null,
          entityName: null,
          meta: null,
        },
        translate,
      ),
    ).toBe("-");
  });
});
