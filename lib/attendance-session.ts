import type { AttendanceStatusValue } from "@/lib/schemas/attendance";

export type AttendanceStatusOrNull = AttendanceStatusValue | null;

export type AttendanceSummary = {
  counts: Record<AttendanceStatusValue, number>;
  marked: number;
  unmarked: number;
  trained: number;
  total: number;
  percent: number | null;
};

export function summarizeAttendance(
  statuses: AttendanceStatusOrNull[],
): AttendanceSummary {
  const counts: Record<AttendanceStatusValue, number> = {
    PRESENT: 0,
    LATE: 0,
    EXCUSED: 0,
    ABSENT: 0,
  };
  let unmarked = 0;
  for (const status of statuses) {
    if (status === null) {
      unmarked += 1;
    } else {
      counts[status] += 1;
    }
  }
  const marked = statuses.length - unmarked;
  const trained = counts.PRESENT + counts.LATE;
  const percent =
    marked > 0 && statuses.length > 0
      ? Math.round((trained / statuses.length) * 100)
      : null;
  return {
    counts,
    marked,
    unmarked,
    trained,
    total: statuses.length,
    percent,
  };
}

export function statusMapFor(
  students: { studentId: string; status: AttendanceStatusOrNull }[],
  status: AttendanceStatusValue,
): Record<string, AttendanceStatusValue> {
  return Object.fromEntries(
    students.map((student) => [student.studentId, status]),
  );
}
