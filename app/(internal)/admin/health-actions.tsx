"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ClipboardCopy, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export function HealthActions({
  diagnostics,
}: {
  diagnostics: Record<string, unknown>;
}) {
  const translate = useTranslations("Admin.health");
  const translateCommon = useTranslations("Common");
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2));
      setStatus("copied");
      window.setTimeout(
        () => setStatus((current) => (current === "copied" ? "idle" : current)),
        1500,
      );
    } catch {
      setStatus("failed");
    }
  }

  const copied = status === "copied";
  const failed = status === "failed";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => router.refresh()}
      >
        <RefreshCw aria-hidden="true" className="size-4" />
        {translate("refresh")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={copyDiagnostics}
        title={failed ? translate("diagnosticsCopyFailed") : undefined}
      >
        {copied ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <ClipboardCopy aria-hidden="true" className="size-4" />
        )}
        {copied
          ? translate("diagnosticsCopied")
          : failed
            ? translateCommon("copyFailedShort")
            : translate("copyDiagnostics")}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied
          ? translate("diagnosticsCopied")
          : failed
            ? translate("diagnosticsCopyFailed")
            : ""}
      </span>
    </div>
  );
}
