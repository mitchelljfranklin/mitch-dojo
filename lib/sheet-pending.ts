export type SheetPendingTracker = {
  setPending: (id: string, pending: boolean) => void;
  isLocked: () => boolean;
  shouldBlockClose: (nextOpen: boolean) => boolean;
};

export function createSheetPendingTracker(): SheetPendingTracker {
  const pendingIds = new Set<string>();

  return {
    setPending(id, pending) {
      if (pending) {
        pendingIds.add(id);
      } else {
        pendingIds.delete(id);
      }
    },
    isLocked() {
      return pendingIds.size > 0;
    },
    shouldBlockClose(nextOpen) {
      return !nextOpen && pendingIds.size > 0;
    },
  };
}
