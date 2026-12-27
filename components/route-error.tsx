"use client";

import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export function RouteError({
  title,
  description,
  retryLabel,
  reset,
  headingLevel = 1,
}: {
  title: string;
  description: string;
  retryLabel: string;
  error?: Error;
  reset: () => void;
  fullHeight?: boolean;
  headingLevel?: 1 | 2;
  liveAlert?: "alert" | "status";
}) {
  const Heading = headingLevel === 2 ? "h2" : "h1";
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-4 p-8 text-center">
      <Heading className="text-2xl font-semibold tracking-tight">
        {title}
      </Heading>
      <p className="text-muted-foreground max-w-md text-sm">{description}</p>
      <Button variant="outline" size="sm" onClick={reset}>
        <RotateCcw className="size-4" aria-hidden="true" />
        {retryLabel}
      </Button>
    </div>
  );
}
