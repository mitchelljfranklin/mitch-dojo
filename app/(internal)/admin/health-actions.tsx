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
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(diagnostics, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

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
      >
        {copied ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <ClipboardCopy aria-hidden="true" className="size-4" />
        )}
        {copied ? translate("diagnosticsCopied") : translate("copyDiagnostics")}
      </Button>
    </div>
  );
}
