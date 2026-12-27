export type TemplateGroup = "reminders" | "booking" | "grading" | "agreement";

export type EditableTemplateDefinition = {
  key: EditableTemplateKey;
  group: TemplateGroup;
  tokens: readonly string[];
};

export const EDITABLE_TEMPLATE_KEYS = [
  "classReminder",
  "paymentReminder",
  "birthday",
  "trialFollowUp",
  "verificationReminder",
  "booking",
  "bookingStaff",
  "gradingInvite",
  "agreementReminder",
] as const;

export type EditableTemplateKey = (typeof EDITABLE_TEMPLATE_KEYS)[number];

export const TEMPLATE_DEFINITIONS: readonly EditableTemplateDefinition[] = [
  {
    key: "classReminder",
    group: "reminders",
    tokens: ["studentName", "className", "classTime", "appName"],
  },
  {
    key: "paymentReminder",
    group: "reminders",
    tokens: ["studentName", "invoiceNumber", "dueDate", "appName"],
  },
  {
    key: "birthday",
    group: "reminders",
    tokens: ["studentName", "appName"],
  },
  {
    key: "trialFollowUp",
    group: "reminders",
    tokens: ["studentName", "trialDays", "appName"],
  },
  {
    key: "verificationReminder",
    group: "reminders",
    tokens: ["trainerName", "verificationName", "expiryDate", "appName"],
  },
  {
    key: "booking",
    group: "booking",
    tokens: ["studentName", "className", "classTime", "appName"],
  },
  {
    key: "bookingStaff",
    group: "booking",
    tokens: [
      "studentName",
      "bookingFor",
      "contact",
      "className",
      "classTime",
      "appName",
    ],
  },
  {
    key: "gradingInvite",
    group: "grading",
    tokens: [
      "studentName",
      "disciplineName",
      "eventName",
      "eventDate",
      "appName",
    ],
  },
  {
    key: "agreementReminder",
    group: "agreement",
    tokens: ["studentName", "documentTitle", "appName"],
  },
];

export const TEMPLATE_GROUPS: readonly TemplateGroup[] = [
  "reminders",
  "booking",
  "grading",
  "agreement",
];

export const SAMPLE_TOKEN_VALUES: Record<string, string> = {
  studentName: "Sample Student",
  className: "Sample Class",
  classTime: "Tomorrow at 18:00",
  invoiceNumber: "1042",
  dueDate: "15 Jan 2027",
  bookingFor: "Child (guardian: Sample Guardian)",
  contact: "parent@example.com",
  disciplineName: "Karate",
  eventName: "Spring Grading",
  eventDate: "21 Mar 2027",
  trialDays: "3",
  documentTitle: "Code of conduct",
  trainerName: "Alex Morgan",
  verificationName: "First aid",
  expiryDate: "1 Mar 2027",
  appName: "Your dojo",
};

export function isEditableTemplateKey(
  value: string,
): value is EditableTemplateKey {
  return (EDITABLE_TEMPLATE_KEYS as readonly string[]).includes(value);
}

export function getTemplateDefinition(
  key: EditableTemplateKey,
): EditableTemplateDefinition {
  const definition = TEMPLATE_DEFINITIONS.find(
    (template) => template.key === key,
  );
  if (!definition) {
    throw new Error(`Unknown template key: ${key}`);
  }
  return definition;
}

export function replaceTemplateTokens(
  text: string,
  values: Record<string, string>,
): string {
  return text.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (match, token: string) => {
      return token in values ? values[token] : match;
    },
  );
}

export function applySampleTemplateData(
  text: string,
  appName: string,
  overrides: Record<string, string> = {},
): string {
  return replaceTemplateTokens(text, {
    ...SAMPLE_TOKEN_VALUES,
    appName,
    ...overrides,
  });
}

export function buildSampleTemplateTokens(
  key: EditableTemplateKey,
  appName: string,
  overrides: Record<string, string> = {},
): Record<string, string> {
  const tokens: Record<string, string> = { appName };
  for (const token of getTemplateDefinition(key).tokens) {
    if (token === "appName") continue;
    tokens[token] = overrides[token] ?? SAMPLE_TOKEN_VALUES[token] ?? token;
  }
  return tokens;
}

export function insertTokenAtSelection(
  value: string,
  token: string,
  selectionStart: number,
  selectionEnd: number,
): { value: string; cursor: number } {
  const insertion = `{{${token}}}`;
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const nextValue = value.slice(0, start) + insertion + value.slice(end);
  return { value: nextValue, cursor: start + insertion.length };
}
