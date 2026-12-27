import {
  calendarDateUtcStart,
  localCalendarDateIso,
  utcCalendarDateIso,
} from "@/lib/calendar-date";
import { startOfWeekMonday } from "@/lib/schedule-week";

export const ATTENDANCE_PRESETS = [
  "today",
  "thisWeek",
  "last4weeks",
  "next7days",
] as const;

export type AttendancePresetKey = (typeof ATTENDANCE_PRESETS)[number];

export function parseAttendancePreset(
  value: string | undefined,
): AttendancePresetKey | undefined {
  if (value && (ATTENDANCE_PRESETS as readonly string[]).includes(value)) {
    return value as AttendancePresetKey;
  }
  return undefined;
}

export function getAttendancePresetRange(
  preset: AttendancePresetKey,
  now: Date = new Date(),
): { from: string; to: string } {
  const todayIso = localCalendarDateIso(now);
  const todayStart = calendarDateUtcStart(todayIso);

  if (preset === "today") {
    return { from: todayIso, to: todayIso };
  }
  if (preset === "next7days") {
    const end = new Date(todayStart);
    end.setUTCDate(end.getUTCDate() + 6);
    return { from: todayIso, to: utcCalendarDateIso(end) };
  }
  if (preset === "thisWeek") {
    const monday = startOfWeekMonday(todayStart);
    const sunday = new Date(monday);
    sunday.setUTCDate(sunday.getUTCDate() + 6);
    return {
      from: utcCalendarDateIso(monday),
      to: utcCalendarDateIso(sunday),
    };
  }
  return {
    from: localCalendarDateIso(now, -27),
    to: todayIso,
  };
}
