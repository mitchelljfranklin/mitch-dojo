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
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      const fullValue =
        value.startsWith("/") && typeof window !== "undefined"
          ? `${window.location.origin}${value}`
          : value;
      await navigator.clipboard.writeText(fullValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  if (compact) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={copy}
        title={value}
        aria-label={ariaLabel}
      >
        {copied ? (
          <Check className="size-4" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )}
        {copied ? translate("copied") : translate("copy")}
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Input
        readOnly
        value={value}
        aria-label={ariaLabel}
        className="font-mono text-xs"
      />
      <Button type="button" variant="outline" onClick={copy}>
        {copied ? (
          <Check className="size-4" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )}
        {copied ? translate("copied") : translate("copy")}
      </Button>
    </div>
  );
}
