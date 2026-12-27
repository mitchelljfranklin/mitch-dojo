"use client";

import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform = navigator.platform || navigator.userAgent || "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

function subscribe() {
  return () => {};
}

export function CommandPaletteShortcut({ className }: { className?: string }) {
  const label = useSyncExternalStore(
    subscribe,
    () => (isApplePlatform() ? "⌘K" : "Ctrl K"),
    () => "Ctrl K",
  );

  return (
    <kbd
      className={cn(
        "bg-muted rounded px-1.5 py-0.5 font-mono text-xs",
        className,
      )}
    >
      {label}
    </kbd>
  );
}
