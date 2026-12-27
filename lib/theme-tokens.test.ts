import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAppearanceSettings: vi.fn(),
}));

vi.mock("@/lib/settings", () => ({
  getAppearanceSettings: mocks.getAppearanceSettings,
}));

const { ThemeTokens } = await import("./theme-tokens");

function appearance(overrides: Record<string, unknown> = {}) {
  return {
    primaryHex: "#123456",
    secondaryHex: "#654321",
    borderRadius: 10,
    logoKey: "",
    ...overrides,
  };
}

async function css(): Promise<string> {
  const element = await ThemeTokens();
  if (!element) return "";
  return (
    (element.props as { dangerouslySetInnerHTML: { __html: string } })
      .dangerouslySetInnerHTML.__html ?? ""
  );
}

beforeEach(() => {
  mocks.getAppearanceSettings.mockReset();
});

describe("ThemeTokens", () => {
  it("emits valid brand colours into the style block", async () => {
    mocks.getAppearanceSettings.mockResolvedValue(appearance());
    const html = await css();
    expect(html).toContain("--primary: #123456;");
    expect(html).toContain("--secondary: #654321;");
  });

  it("ignores malformed hex values before injecting CSS", async () => {
    mocks.getAppearanceSettings.mockResolvedValue(
      appearance({
        primaryHex: "#123456; } body { background: red } :root {",
        secondaryHex: "javascript:alert(1)",
      }),
    );
    const html = await css();
    expect(html).not.toContain("background: red");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("--primary:");
    expect(html).not.toContain("--secondary:");
  });
});
