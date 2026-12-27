import { localCalendarDateIso } from "@/lib/calendar-date";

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
  if (preset === "today") {
    const today = localCalendarDateIso(now);
    return { from: today, to: today };
  }
  if (preset === "next7days") {
    return {
      from: localCalendarDateIso(now),
      to: localCalendarDateIso(now, 7),
    };
  }
  if (preset === "thisWeek") {
    const local = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    );
    const weekday = local.getUTCDay();
    const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
    local.setUTCDate(local.getUTCDate() + offsetToMonday);
    const monday = localCalendarDateIso(local);
    local.setUTCDate(local.getUTCDate() + 6);
    const sunday = localCalendarDateIso(local);
    return { from: monday, to: sunday };
  }
  return {
    from: localCalendarDateIso(now, -27),
    to: localCalendarDateIso(now),
  };
}
