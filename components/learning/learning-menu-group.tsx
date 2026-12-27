"use client";

import { type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

// A collapsible menu group. Closing it also closes any nested groups so the
// chevrons always reflect what is actually visible.
export function LearningMenuGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details
      className="learning-menu-group"
      onToggle={(event) => {
        if (event.currentTarget.open) return;
        event.currentTarget.querySelectorAll("details").forEach((nested) => {
          nested.open = false;
        });
      }}
    >
      <summary className="hover:bg-muted focus-visible:ring-ring/50 flex cursor-pointer list-none items-center justify-between gap-2 rounded-md px-2 py-1 text-sm font-medium outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
        <span dir="auto">{label}</span>
        <ChevronRight
          className="learning-menu-chevron text-muted-foreground size-3.5 shrink-0 rtl:rotate-180"
          aria-hidden
        />
      </summary>
      <ul className="mt-1 flex flex-col gap-0.5 border-s ps-2">{children}</ul>
    </details>
  );
}
