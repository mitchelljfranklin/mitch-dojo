import { describe, expect, it } from "vitest";

import {
  applySampleTemplateData,
  buildSampleTemplateTokens,
  getTemplateDefinition,
  insertTokenAtSelection,
  isEditableTemplateKey,
  replaceTemplateTokens,
  TEMPLATE_DEFINITIONS,
} from "./email-templates";

describe("email template metadata", () => {
  it("defines all nine editable templates including verification reminders", () => {
    expect(TEMPLATE_DEFINITIONS).toHaveLength(9);
    expect(TEMPLATE_DEFINITIONS.map((item) => item.key)).toContain(
      "verificationReminder",
    );
    expect(isEditableTemplateKey("verificationReminder")).toBe(true);
    expect(isEditableTemplateKey("portalLink")).toBe(false);
  });

  it("uses the real token names", () => {
    expect(getTemplateDefinition("classReminder").tokens).toEqual([
      "studentName",
      "className",
      "classTime",
      "appName",
    ]);
    expect(getTemplateDefinition("verificationReminder").tokens).toEqual([
      "trainerName",
      "verificationName",
      "expiryDate",
      "appName",
    ]);
  });
});

describe("template token rendering", () => {
  it("replaces known tokens and keeps unknown ones", () => {
    expect(
      replaceTemplateTokens("Hi {{studentName}} at {{ appName }} {{unknown}}", {
        studentName: "Ava",
        appName: "Dojo",
      }),
    ).toBe("Hi Ava at Dojo {{unknown}}");
  });

  it("renders sample data with the real organization name", () => {
    expect(
      applySampleTemplateData("{{className}} — {{appName}}", "Sakura MA"),
    ).toBe("Sample Class — Sakura MA");
  });

  it("builds sample tokens only for the selected template", () => {
    expect(
      buildSampleTemplateTokens("birthday", "Sakura MA", {
        studentName: "Ava Patel",
      }),
    ).toEqual({ appName: "Sakura MA", studentName: "Ava Patel" });
  });
});

describe("insertTokenAtSelection", () => {
  it("inserts at the cursor and moves the cursor after the token", () => {
    expect(insertTokenAtSelection("Hello ", "studentName", 6, 6)).toEqual({
      value: "Hello {{studentName}}",
      cursor: 21,
    });
  });

  it("replaces the selected text", () => {
    expect(insertTokenAtSelection("Hi there!", "className", 3, 8)).toEqual({
      value: "Hi {{className}}!",
      cursor: 16,
    });
  });

  it("clamps out-of-range selections", () => {
    expect(insertTokenAtSelection("abc", "appName", 99, 99)).toEqual({
      value: "abc{{appName}}",
      cursor: 14,
    });
  });
});
