// Pure rules for the public check-in page.

export const CHECKIN_UNDO_WINDOW_SECONDS = 120;

export type CheckinAttendanceRecord = {
  status: string;
  source: string;
  markedAt: Date;
};

export function isCheckedInStatus(status: string): boolean {
  return status === "PRESENT" || status === "LATE";
}

// Only a kiosk-created PRESENT row (source CHECKIN) can be undone, and only
// within the short window after it was marked. Staff marks (MANUAL, LATE,
// EXCUSED, ABSENT) and older check-ins are never removed by the public page.
export function canUndoCheckin(
  row: CheckinAttendanceRecord | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!row) return false;
  if (row.status !== "PRESENT" || row.source !== "CHECKIN") return false;
  const elapsedMs = now.getTime() - row.markedAt.getTime();
  return (
    elapsedMs >= -5_000 && elapsedMs <= CHECKIN_UNDO_WINDOW_SECONDS * 1_000
  );
}
