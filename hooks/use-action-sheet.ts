"use client";

import { useCallback, useRef, useState } from "react";

function focusMainFallback() {
  const fallback =
    document.getElementById("main-content") ??
    document.querySelector<HTMLElement>("main");
  if (fallback) {
    if (!fallback.hasAttribute("tabindex")) {
      fallback.setAttribute("tabindex", "-1");
    }
    fallback.focus({ preventScroll: true });
  }
}

function focusElementOrMain(trigger: HTMLButtonElement | null) {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    if (trigger?.isConnected && !trigger.disabled) {
      trigger.focus();
      if (document.activeElement === trigger) return;
    }
    focusMainFallback();
  }, 0);
}

export function focusMainContent() {
  if (typeof window === "undefined") return;
  window.setTimeout(focusMainFallback, 0);
}

// For manager/list sheets that derive their open state from a selected row
// and have many possible trigger buttons: remember the clicked button and
// return focus to it when the sheet closes.
export function useSheetTriggerFocus() {
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const rememberTrigger = useCallback((trigger: HTMLButtonElement | null) => {
    triggerRef.current = trigger;
  }, []);

  const restoreFocus = useCallback(() => {
    focusElementOrMain(triggerRef.current);
  }, []);

  return { triggerRef, rememberTrigger, restoreFocus };
}

// Controlled state for a sheet opened by a plain button (not a Radix
// SheetTrigger). Radix only restores focus to a SheetTrigger, so this tracks
// the trigger element and returns focus to it when the sheet closes.
export function useActionSheet() {
  const [open, setOpen] = useState(false);
  const { triggerRef, rememberTrigger, restoreFocus } = useSheetTriggerFocus();

  const close = useCallback(() => {
    setOpen(false);
    restoreFocus();
  }, [restoreFocus]);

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

  return {
    open,
    setOpen,
    close,
    onOpenChange,
    triggerRef,
    rememberTrigger,
    restoreFocus,
  };
}
