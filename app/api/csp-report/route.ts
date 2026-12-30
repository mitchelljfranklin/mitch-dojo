import { MAX_CSP_LOG_FIELD_LENGTH, MAX_CSP_REPORT_BYTES } from "@/lib/csp";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatReportField(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const singleLine = value
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
    .trim();
  if (!singleLine) return fallback;
  if (singleLine.length <= MAX_CSP_LOG_FIELD_LENGTH) return singleLine;
  return `${singleLine.slice(0, MAX_CSP_LOG_FIELD_LENGTH)}...`;
}

// CSP reports come from an unauthenticated endpoint, so cap both the raw bytes
// read and the field sizes written to logs.
async function readBoundedBody(
  request: Request,
  limitBytes: number,
): Promise<string | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const declaredBytes = Number(contentLength);
    if (Number.isFinite(declaredBytes) && declaredBytes > limitBytes) {
      return null;
    }
  }
  if (!request.body) return "";

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > limitBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(buffer);
}

export async function POST(request: Request) {
  try {
    const text = await readBoundedBody(request, MAX_CSP_REPORT_BYTES);
    if (text === null) {
      return new Response(null, { status: 413 });
    }
    const body: unknown = JSON.parse(text);
    if (isRecord(body) && isRecord(body["csp-report"])) {
      const report = body["csp-report"];
      const documentUri = formatReportField(report["document-uri"], "?");
      const directive = formatReportField(
        report["violated-directive"],
        "unknown directive",
      );
      const blockedUri = formatReportField(report["blocked-uri"], "?");
      console.warn(
        "[csp] violation:",
        `${documentUri} — ${directive} — blocked: ${blockedUri}`,
      );
    }
  } catch {
    // Malformed or unreadable report bodies are silently discarded.
  }

  return new Response(null, { status: 204 });
}
