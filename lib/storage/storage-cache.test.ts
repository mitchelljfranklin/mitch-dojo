import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getStorageSettings: vi.fn(),
  createS3Storage: vi.fn(),
}));

vi.mock("@/lib/settings/index", () => ({
  getStorageSettings: mocks.getStorageSettings,
}));
vi.mock("./s3", () => ({ createS3Storage: mocks.createS3Storage }));
vi.mock("./azure", () => ({
  createAzureBlobStorage: vi.fn(),
}));

function storageStub(label: string) {
  return {
    save: vi.fn(async () => undefined),
    read: vi.fn(async () => Buffer.from(label)),
    delete: vi.fn(async () => undefined),
    list: vi.fn(async () => []),
  };
}

function s3Settings(secretAccessKey: string) {
  return {
    provider: "s3",
    s3Bucket: "bucket",
    s3Region: "us-east-1",
    s3AccessKeyId: "access-key",
    s3SecretAccessKey: secretAccessKey,
    azureConnectionString: "",
    azureContainerName: "",
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe("getStorage cache invalidation", () => {
  it("reinitializes when an S3 credential changes", async () => {
    const first = storageStub("first");
    const second = storageStub("second");
    let settings = s3Settings("secret-one");
    mocks.getStorageSettings.mockImplementation(async () => settings);
    mocks.createS3Storage
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);

    const { getStorage } = await import("./index");
    expect(await getStorage()).toBe(first);
    expect(await getStorage()).toBe(first);

    settings = s3Settings("secret-two");
    expect(await getStorage()).toBe(second);
    expect(mocks.createS3Storage).toHaveBeenCalledTimes(2);
  });

  it("reinitializes when S3 credentials change after a failed initialization fell back to local", async () => {
    const good = storageStub("good");
    let settings = s3Settings("bad-secret");
    mocks.getStorageSettings.mockImplementation(async () => settings);
    mocks.createS3Storage
      .mockRejectedValueOnce(new Error("invalid credentials"))
      .mockResolvedValueOnce(good);

    const { getStorage } = await import("./index");
    const fallback = await getStorage();
    expect(fallback).not.toBe(good);
    expect(mocks.createS3Storage).toHaveBeenCalledTimes(1);

    settings = s3Settings("good-secret");
    expect(await getStorage()).toBe(good);
    expect(mocks.createS3Storage).toHaveBeenCalledTimes(2);
  });

  it("does not reuse an in-flight initialization for a different fingerprint", async () => {
    const first = storageStub("first");
    const second = storageStub("second");
    let settings = s3Settings("secret-one");
    let resolveFirst!: (value: typeof first) => void;
    const firstPromise = new Promise<typeof first>((resolve) => {
      resolveFirst = resolve;
    });
    mocks.getStorageSettings.mockImplementation(async () => settings);
    mocks.createS3Storage
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(second);

    const { getStorage } = await import("./index");
    const firstCall = getStorage();
    await vi.waitFor(() => {
      expect(mocks.createS3Storage).toHaveBeenCalledTimes(1);
    });

    settings = s3Settings("secret-two");
    const secondCall = getStorage();
    resolveFirst(first);
    expect(await firstCall).toBe(first);
    expect(await secondCall).toBe(second);
    expect(mocks.createS3Storage).toHaveBeenCalledTimes(2);
  });
});
