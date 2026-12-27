"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function CopyLink({
  value,
  ariaLabel,
  compact = false,
}: {
  value: string;
  ariaLabel?: string;
  compact?: boolean;
}) {
  const translate = useTranslations("Common");
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      const fullValue =
        value.startsWith("/") && typeof window !== "undefined"
          ? `${window.location.origin}${value}`
          : value;
      await navigator.clipboard.writeText(fullValue);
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
  const label = copied
    ? translate("copied")
    : failed
      ? translate("copyFailedShort")
      : translate("copy");

  if (compact) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={copy}
          title={failed ? translate("copyFailed") : value}
          aria-label={
            failed
              ? `${translate("copyFailedShort")} — ${translate("copyFailed")}`
              : copied
                ? `${ariaLabel ?? translate("copy")} — ${translate("copied")}`
                : ariaLabel
          }
        >
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {label}
        </Button>
        <span className="sr-only" role="status" aria-live="polite">
          {copied ? translate("copied") : failed ? translate("copyFailed") : ""}
        </span>
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        readOnly
        value={value}
        aria-label={ariaLabel}
        className="font-mono text-xs"
      />
      <Button
        type="button"
        variant="outline"
        onClick={copy}
        title={failed ? translate("copyFailed") : undefined}
      >
        {copied ? (
          <Check className="size-4" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )}
        {label}
      </Button>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? translate("copied") : failed ? translate("copyFailed") : ""}
      </span>
    </div>
  );
}
