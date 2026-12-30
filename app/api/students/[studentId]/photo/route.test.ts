import { beforeEach, describe, expect, it, vi } from "vitest";

import { PERMISSIONS } from "@/lib/permissions";

const mocks = vi.hoisted(() => ({
  requireAnyApiPermission: vi.fn(),
  findUnique: vi.fn(),
  storageRead: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireAnyApiPermission: mocks.requireAnyApiPermission,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { student: { findUnique: mocks.findUnique } },
}));
vi.mock("@/lib/storage", () => ({
  storage: { read: mocks.storageRead },
}));

const { GET } = await import("./route");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAnyApiPermission.mockResolvedValue({
    id: "staff-1",
    permissions: [PERMISSIONS.ATTENDANCE_VIEW],
  });
  mocks.findUnique.mockResolvedValue({ photoKey: "student-photo.png" });
  mocks.storageRead.mockResolvedValue(Buffer.from([0x89, 0x50, 0x4e]));
});

describe("GET /api/students/[studentId]/photo", () => {
  it("allows students:view or attendance:view to load roster photos", async () => {
    const response = await GET(
      new Request("http://localhost/api/students/stu-1/photo"),
      { params: Promise.resolve({ studentId: "stu-1" }) },
    );

    expect(mocks.requireAnyApiPermission).toHaveBeenCalledWith([
      PERMISSIONS.STUDENTS_VIEW,
      PERMISSIONS.ATTENDANCE_VIEW,
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe(
      "private, max-age=86400",
    );
    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      Buffer.from([0x89, 0x50, 0x4e]),
    );
  });

  it("passes through authorization failures", async () => {
    mocks.requireAnyApiPermission.mockResolvedValueOnce(
      new Response(null, { status: 403 }),
    );
    const response = await GET(
      new Request("http://localhost/api/students/stu-1/photo"),
      { params: Promise.resolve({ studentId: "stu-1" }) },
    );

    expect(response.status).toBe(403);
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});
