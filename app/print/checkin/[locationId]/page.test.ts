import { isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  getLocation: vi.fn(),
  getTranslations: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/auth", () => ({
  requirePermission: mocks.requirePermission,
}));
vi.mock("@/lib/db/locations", () => ({
  getLocation: mocks.getLocation,
}));
vi.mock("@/lib/env", () => ({
  env: { APP_URL: "https://dojo.example.com/" },
}));

const PrintCheckinQrPageModule = await import("./page");
const PrintCheckinQrPage = PrintCheckinQrPageModule.default;

type CollectedTree = {
  strings: string[];
  elements: Array<{ type: unknown; props: Record<string, unknown> }>;
};

function collectTree(node: ReactNode, result: CollectedTree): CollectedTree {
  if (node === null || node === undefined || typeof node === "boolean") {
    return result;
  }
  if (typeof node === "string" || typeof node === "number") {
    result.strings.push(String(node));
    return result;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectTree(child, result);
    return result;
  }
  if (!isValidElement(node)) return result;
  const props = node.props as Record<string, unknown>;
  result.elements.push({ type: node.type, props });
  if (props.children !== undefined) {
    collectTree(props.children as ReactNode, result);
  }
  return result;
}

async function renderPage(locationId = "loc-1") {
  const element = await PrintCheckinQrPage({
    params: Promise.resolve({ locationId }),
  });
  return collectTree(element, { strings: [], elements: [] });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.getTranslations.mockResolvedValue((key: string) => key);
});

describe("print check-in QR page", () => {
  it("requires locations:edit before loading the location", async () => {
    mocks.requirePermission.mockRejectedValueOnce(new Error("FORBIDDEN"));
    await expect(renderPage()).rejects.toThrow("FORBIDDEN");
    expect(mocks.requirePermission).toHaveBeenCalledWith("locations:edit");
    expect(mocks.getLocation).not.toHaveBeenCalled();
  });

  it("calls notFound for a missing location", async () => {
    mocks.getLocation.mockResolvedValue(null);
    await expect(renderPage("missing")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mocks.notFound).toHaveBeenCalled();
  });

  it("renders the QR image and public URL for an active location with a token", async () => {
    mocks.getLocation.mockResolvedValue({
      id: "loc-1",
      name: "Main Dojo",
      isActive: true,
      checkinToken: "token-abc",
    });
    const tree = await renderPage();
    const image = tree.elements.find((element) => element.type === "img");
    expect(image?.props.src).toBe(
      "/api/locations/loc-1/checkin-qr?v=token-abc",
    );
    expect(tree.strings).toContain("heading");
    expect(tree.strings).toContain("Main Dojo");
    expect(tree.strings).toContain(
      "https://dojo.example.com/checkin/token-abc",
    );
    const backLink = tree.elements.find(
      (element) => element.props.href === "/admin/locations",
    );
    expect(backLink).toBeDefined();
  });

  it("shows the no-token message when an active location has no token", async () => {
    mocks.getLocation.mockResolvedValue({
      id: "loc-2",
      name: "Northside",
      isActive: true,
      checkinToken: null,
    });
    const tree = await renderPage("loc-2");
    expect(
      tree.elements.find((element) => element.type === "img"),
    ).toBeUndefined();
    expect(tree.strings).toContain("noTokenTitle");
    expect(tree.strings).toContain("noTokenDescription");
    expect(tree.strings).not.toContain("heading");
  });

  it("shows the inactive message and disables the QR for inactive locations", async () => {
    mocks.getLocation.mockResolvedValue({
      id: "loc-3",
      name: "Closed Site",
      isActive: false,
      checkinToken: "token-still-stored",
    });
    const tree = await renderPage("loc-3");
    expect(
      tree.elements.find((element) => element.type === "img"),
    ).toBeUndefined();
    expect(tree.strings).toContain("inactiveTitle");
    expect(tree.strings).toContain("inactiveDescription");
    expect(tree.strings).not.toContain("token-still-stored");
  });

  it("metadata is non-indexable", async () => {
    const metadata = await PrintCheckinQrPageModule.generateMetadata();
    expect(metadata.title).toBe("title");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
