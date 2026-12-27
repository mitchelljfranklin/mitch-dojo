"use client";

import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RouteError({
  title,
  description,
  retryLabel,
  error,
  reset,
  fullHeight = false,
  headingLevel = 1,
  liveAlert = "alert",
  className,
}: {
  title: string;
  description: string;
  retryLabel: string;
  error?: Error & { digest?: string };
  reset: () => void;
  fullHeight?: boolean;
  headingLevel?: 1 | 2;
  liveAlert?: "alert" | "status";
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h1";
  return (
    <div
      role={liveAlert}
      aria-live={liveAlert === "status" ? "polite" : "assertive"}
      className={cn(
        "flex flex-col items-center justify-center gap-4 p-8 text-center",
        fullHeight ? "min-h-svh" : "min-h-64",
        className,
      )}
    >
      <Heading className="text-2xl font-semibold tracking-tight">
        {title}
      </Heading>
      <p className="text-muted-foreground max-w-md text-sm">{description}</p>
      {error?.digest ? (
        <p className="text-muted-foreground font-mono text-xs">
          {error.digest}
        </p>
      ) : null}
      <Button variant="outline" size="sm" onClick={reset}>
        <RotateCcw className="size-4" aria-hidden="true" />
        {retryLabel}
      </Button>
    </div>
  );
}
