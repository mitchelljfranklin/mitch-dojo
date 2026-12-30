import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireApiPermission: vi.fn(),
  findFirst: vi.fn(),
  storageRead: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  requireApiPermission: mocks.requireApiPermission,
}));
vi.mock("@/lib/permissions", () => ({
  PERMISSIONS: { STUDENTS_VIEW: "students:view" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { attachment: { findFirst: mocks.findFirst } },
}));
vi.mock("@/lib/storage", () => ({
  storage: { read: mocks.storageRead },
}));

const { GET } = await import("./route");

function request(query = "?studentId=student-1") {
  return new Request(`http://localhost/api/attachments/attachment-1${query}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireApiPermission.mockResolvedValue({ id: "staff-1" });
  mocks.findFirst.mockResolvedValue({
    id: "attachment-1",
    entityType: "Student",
    entityId: "student-1",
    storageKey: "student-attachment-1.pdf",
    mimeType: "application/pdf",
    fileName: "form.pdf",
  });
  mocks.storageRead.mockResolvedValue(Buffer.from("%PDF-1.4"));
});

describe("GET /api/attachments/[attachmentId]", () => {
  it("requires a matching student scope before reading an attachment", async () => {
    const missingScope = await GET(request(""), {
      params: Promise.resolve({ attachmentId: "attachment-1" }),
    });
    expect(missingScope.status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();

    mocks.findFirst.mockResolvedValueOnce(null);
    const wrongStudent = await GET(request("?studentId=student-2"), {
      params: Promise.resolve({ attachmentId: "attachment-1" }),
    });
    expect(wrongStudent.status).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: {
        id: "attachment-1",
        entityType: "Student",
        entityId: "student-2",
      },
    });
    expect(mocks.storageRead).not.toHaveBeenCalled();
  });

  it("serves the attachment only for its owning student", async () => {
    const response = await GET(request(), {
      params: Promise.resolve({ attachmentId: "attachment-1" }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(await response.text()).toContain("%PDF-1.4");
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: {
        id: "attachment-1",
        entityType: "Student",
        entityId: "student-1",
      },
    });
  });

  it("returns the auth failure response", async () => {
    const denied = new Response("Forbidden", { status: 403 });
    mocks.requireApiPermission.mockResolvedValueOnce(denied);
    const response = await GET(request(), {
      params: Promise.resolve({ attachmentId: "attachment-1" }),
    });
    expect(response).toBe(denied);
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });
});
