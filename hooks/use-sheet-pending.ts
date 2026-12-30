"use client";

import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { createSheetPendingTracker } from "@/lib/sheet-pending";

type SheetPendingController = {
  isLocked: () => boolean;
  setPending: (id: string, pending: boolean) => void;
};

export const SheetPendingControllerContext =
  createContext<SheetPendingController | null>(null);
export const SheetPendingStateContext = createContext(false);

export function useSheetPendingController(
  onOpenChange?: (open: boolean) => void,
) {
  const trackerRef = useRef<ReturnType<
    typeof createSheetPendingTracker
  > | null>(null);
  if (trackerRef.current === null) {
    trackerRef.current = createSheetPendingTracker();
  }
  const tracker = trackerRef.current;
  const [locked, setLocked] = useState(false);

  const setPending = useCallback(
    (id: string, pending: boolean) => {
      tracker.setPending(id, pending);
      setLocked(tracker.isLocked());
    },
    [tracker],
  );

  const isLocked = useCallback(() => tracker.isLocked(), [tracker]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (tracker.shouldBlockClose(nextOpen)) return;
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, tracker],
  );

  const controller = useMemo(
    () => ({ isLocked, setPending }),
    [isLocked, setPending],
  );

  return { controller, locked, handleOpenChange };
}

export function useSheetPendingState(): boolean {
  return useContext(SheetPendingStateContext);
}

export function useSheetPendingLock(pending: boolean) {
  const controller = useContext(SheetPendingControllerContext);
  const lockId = useId();

  useLayoutEffect(() => {
    if (!controller) return;
    controller.setPending(lockId, pending);
    return () => controller.setPending(lockId, false);
  }, [controller, lockId, pending]);
}

export function useSheetPendingClose(onClose: () => void, pending: boolean) {
  const controller = useContext(SheetPendingControllerContext);
  useSheetPendingLock(pending);

  return useCallback(() => {
    if (pending || controller?.isLocked()) return;
    onClose();
  }, [controller, onClose, pending]);
}
