import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  findUnique: vi.fn(),
  toString: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requirePermission,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    location: {
      findUnique: mocks.findUnique,
    },
  },
}));
vi.mock("qrcode", () => ({
  default: {
    toString: mocks.toString,
  },
}));
vi.mock("@/lib/env", () => ({
  env: { APP_URL: "http://localhost:3000" },
}));

const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requirePermission.mockResolvedValue({ id: "staff-1" });
  mocks.findUnique.mockResolvedValue({
    id: "loc-1",
    isActive: true,
    checkinToken: "token-abc",
  });
  mocks.toString.mockResolvedValue("<svg></svg>");
});

describe("GET /api/locations/[locationId]/checkin-qr", () => {
  it("requires locations:edit", async () => {
    mocks.requirePermission.mockResolvedValueOnce(
      new Response(null, { status: 403 }),
    );
    const forbidden = await GET(
      new Request("http://localhost/api/locations/loc-1/checkin-qr"),
      { params: Promise.resolve({ locationId: "loc-1" }) },
    );
    expect(forbidden.status).toBe(403);
    expect(mocks.requirePermission).toHaveBeenCalledWith("locations:edit");
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("returns 404 for a missing location or an inactive/token-less site", async () => {
    mocks.findUnique.mockResolvedValueOnce(null);
    const missing = await GET(
      new Request("http://localhost/api/locations/missing/checkin-qr"),
      { params: Promise.resolve({ locationId: "missing" }) },
    );
    expect(missing.status).toBe(404);

    mocks.findUnique.mockResolvedValueOnce({
      id: "loc-2",
      isActive: false,
      checkinToken: "token-abc",
    });
    const inactive = await GET(
      new Request("http://localhost/api/locations/loc-2/checkin-qr"),
      { params: Promise.resolve({ locationId: "loc-2" }) },
    );
    expect(inactive.status).toBe(404);

    mocks.findUnique.mockResolvedValueOnce({
      id: "loc-3",
      isActive: true,
      checkinToken: null,
    });
    const noToken = await GET(
      new Request("http://localhost/api/locations/loc-3/checkin-qr"),
      { params: Promise.resolve({ locationId: "loc-3" }) },
    );
    expect(noToken.status).toBe(404);
    expect(mocks.toString).not.toHaveBeenCalled();
  });

  it("renders the SVG QR for the public check-in URL when active with a token", async () => {
    const response = await GET(
      new Request("http://localhost/api/locations/loc-1/checkin-qr"),
      { params: Promise.resolve({ locationId: "loc-1" }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("<svg></svg>");
    expect(mocks.toString).toHaveBeenCalledWith(
      "http://localhost:3000/checkin/token-abc",
      { type: "svg", margin: 1 },
    );
  });
});
