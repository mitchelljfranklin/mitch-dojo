"use client";

import { useCallback, useRef, useState } from "react";

// Controlled state for a sheet opened by a plain button (not a Radix
// SheetTrigger). Radix only restores focus to a SheetTrigger, so this tracks
// the trigger element and returns focus to it when the sheet closes.
export function useActionSheet() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        const trigger = triggerRef.current;
        if (trigger?.isConnected && !trigger.disabled) {
          trigger.focus();
          return;
        }
        const fallback =
          document.getElementById("main-content") ??
          document.querySelector<HTMLElement>("main");
        if (fallback) {
          if (!fallback.hasAttribute("tabindex")) {
            fallback.setAttribute("tabindex", "-1");
          }
          fallback.focus({ preventScroll: true });
        }
      }, 0);
    }
  }, []);

  const onOpenChange = useCallback(
    (next: boolean) => {
      if (next) {
        setOpen(true);
      } else {
        close();
      }
    },
    [close],
  );

  return { open, setOpen, close, onOpenChange, triggerRef };
}
