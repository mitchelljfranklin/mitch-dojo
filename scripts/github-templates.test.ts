import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const files = {
  bugReport: ".github/ISSUE_TEMPLATE/bug_report.yml",
  featureRequest: ".github/ISSUE_TEMPLATE/feature_request.yml",
  config: ".github/ISSUE_TEMPLATE/config.yml",
  pullRequest: ".github/PULL_REQUEST_TEMPLATE.md",
};

function read(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}

describe("GitHub issue and pull request templates", () => {
  it("describe Mitch-Dojo instead of Mitch-Risk", () => {
    const combined = Object.values(files).map(read).join("\n");
    expect(combined).not.toMatch(/mitch[- ]?risk/i);
    expect(combined).not.toContain("risk.mitchforge.com");
    expect(combined).not.toContain("vendor risk");
    expect(combined).not.toContain("Vendor management");
    expect(combined).not.toContain("questionnaire");

    expect(read(files.bugReport)).toContain("Mitch-Dojo");
    expect(read(files.featureRequest)).toContain("martial arts school");
  });

  it("point contact links at the Mitch-Dojo repository and docs", () => {
    const config = read(files.config);
    expect(config).toContain(
      "https://github.com/mitchelljfranklin/mitch-dojo/blob/master/SECURITY.md",
    );
    expect(config).toContain("https://dojo.mitchforge.com");
    expect(config).toContain(
      "https://github.com/mitchelljfranklin/mitch-dojo#quick-start",
    );
  });

  it("use current repository checks in the pull request template", () => {
    const pullRequest = read(files.pullRequest);
    expect(pullRequest).toContain("npm run typecheck");
    expect(pullRequest).toContain("npm run test");
    expect(pullRequest).toContain("RBAC conventions");
    expect(pullRequest).not.toContain("lib/openapi.json");
  });

  it("contain only ASCII text (no mojibake or replacement characters)", () => {
    for (const file of Object.values(files)) {
      const content = read(file);
      expect(content, file).not.toMatch(/[^\x00-\x7F]/);
    }
  });
});
