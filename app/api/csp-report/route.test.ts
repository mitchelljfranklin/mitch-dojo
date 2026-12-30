import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_CSP_LOG_FIELD_LENGTH, MAX_CSP_REPORT_BYTES } from "@/lib/csp";

import { POST } from "./route";

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/csp-report", {
    method: "POST",
    headers: { "content-type": "application/csp-report" },
    body: JSON.stringify(body),
  });
}

function chunkedReportStream(chunkCount: number, chunkSize: number) {
  const encoder = new TextEncoder();
  let chunksProvided = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (chunksProvided >= chunkCount) {
        controller.close();
        return;
      }
      chunksProvided += 1;
      controller.enqueue(encoder.encode("x".repeat(chunkSize)));
    },
  });
  return { stream, getChunksProvided: () => chunksProvided };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/csp-report", () => {
  it("logs a valid report as a sanitized single line", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const longUri = `https://dojo.test/${"a".repeat(600)}`;
    const response = await POST(
      jsonRequest({
        "csp-report": {
          "document-uri": `https://dojo.test/page\r\nForged: ${longUri}`,
          "violated-directive": "script-src",
          "blocked-uri": "https://evil.test/script.js",
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
    const expectedUri = `https://dojo.test/page Forged: ${longUri}`.slice(
      0,
      MAX_CSP_LOG_FIELD_LENGTH,
    );
    const logged = warn.mock.calls[0]![1] as string;
    expect(logged).toBe(
      `${expectedUri}... — script-src — blocked: https://evil.test/script.js`,
    );
    expect(logged).not.toContain("\r");
    expect(logged).not.toContain("\n");
  });

  it("replaces all control characters and Unicode line separators in logged fields", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const response = await POST(
      jsonRequest({
        "csp-report": {
          "document-uri":
            "https://dojo.test/page\u001b[31m\u0000\u2028Forged\u2029line\v\f",
          "violated-directive": "script-src",
          "blocked-uri": "javascript:alert(1)",
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![1]).toBe(
      "https://dojo.test/page [31m Forged line — script-src — blocked: javascript:alert(1)",
    );
  });

  it("accepts a report of exactly the byte cap", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const baseReport = {
      "document-uri": "",
      "violated-directive": "script-src",
      "blocked-uri": "https://evil.test/script.js",
    };
    const prefix = "https://dojo.test/";
    const baseBytes = Buffer.byteLength(
      JSON.stringify({ "csp-report": baseReport }),
      "utf8",
    );
    const paddingLength = MAX_CSP_REPORT_BYTES - baseBytes - prefix.length;
    const payload = JSON.stringify({
      "csp-report": {
        ...baseReport,
        "document-uri": `${prefix}${"a".repeat(paddingLength)}`,
      },
    });
    expect(Buffer.byteLength(payload, "utf8")).toBe(MAX_CSP_REPORT_BYTES);

    const response = await POST(
      new Request("http://localhost/api/csp-report", {
        method: "POST",
        headers: {
          "content-type": "application/csp-report",
          "content-length": String(MAX_CSP_REPORT_BYTES),
        },
        body: payload,
      }),
    );

    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("accepts a chunked report under the cap and logs it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bytes = new TextEncoder().encode(
      JSON.stringify({
        "csp-report": {
          "document-uri": "https://dojo.test/page",
          "violated-directive": "script-src",
          "blocked-uri": "https://evil.test/script.js",
        },
      }),
    );
    const splitAt = Math.floor(bytes.length / 2);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, splitAt));
        controller.enqueue(bytes.slice(splitAt));
        controller.close();
      },
    });
    const request = new Request("http://localhost/api/csp-report", {
      method: "POST",
      body: stream,
      duplex: "half",
    } as RequestInit);
    request.headers.delete("content-length");

    const response = await POST(request);

    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("discards malformed or non-object reports without logging", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const malformed = await POST(
      new Request("http://localhost/api/csp-report", {
        method: "POST",
        body: "{not json",
      }),
    );
    const arrayBody = await POST(
      jsonRequest({ "csp-report": ["https://dojo.test"] }),
    );
    const invalidReport = await POST(jsonRequest({ "csp-report": null }));

    expect(malformed.status).toBe(204);
    expect(arrayBody.status).toBe(204);
    expect(invalidReport.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("rejects an oversized content-length without parsing the body", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const payload = JSON.stringify({
      "csp-report": {
        "document-uri": "https://dojo.test/page",
        "violated-directive": "script-src",
        "blocked-uri": "https://evil.test/script.js",
      },
    });
    const response = await POST(
      new Request("http://localhost/api/csp-report", {
        method: "POST",
        headers: {
          "content-length": String(MAX_CSP_REPORT_BYTES + 1),
        },
        body: payload,
      }),
    );

    expect(response.status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
  });

  it("stops reading a chunked body once it exceeds the byte cap", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { stream, getChunksProvided } = chunkedReportStream(16, 8 * 1024);
    const request = new Request("http://localhost/api/csp-report", {
      method: "POST",
      body: stream,
      duplex: "half",
    } as RequestInit);
    request.headers.delete("content-length");

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(warn).not.toHaveBeenCalled();
    expect(getChunksProvided()).toBeGreaterThanOrEqual(3);
    expect(getChunksProvided()).toBeLessThanOrEqual(4);
  });
});
