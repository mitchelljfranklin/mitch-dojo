import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");

describe("docker publish workflow", () => {
  const workflow = readFileSync(
    resolve(ROOT, ".github/workflows/docker-publish.yml"),
    "utf8",
  );

  it("publishes multi-architecture images for amd64 and arm64", () => {
    expect(workflow).toMatch(/platforms:\s*linux\/amd64,linux\/arm64(?:\s|$)/);
  });

  it("enables QEMU emulation before configuring buildx", () => {
    const qemuIndex = workflow.indexOf("docker/setup-qemu-action@v4");
    const buildxIndex = workflow.indexOf("docker/setup-buildx-action@v4");
    expect(qemuIndex).toBeGreaterThan(-1);
    expect(buildxIndex).toBeGreaterThan(qemuIndex);
  });

  it("passes the source commit into the image build", () => {
    expect(workflow).toMatch(
      /build-args:\s*\|\s*\n\s*BUILD_COMMIT=\$\{\{\s*github\.sha\s*\}\}/,
    );
  });
});
