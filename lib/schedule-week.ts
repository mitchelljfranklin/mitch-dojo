import { localCalendarDateIso } from "@/lib/calendar-date";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

// Monday of the week containing the given local calendar date, as a UTC-midnight
// Date (the same convention as ClassSession.date).
export function startOfWeekMonday(date: Date = new Date()): Date {
  const local = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const weekday = local.getUTCDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  local.setUTCDate(local.getUTCDate() + offset);
  return local;
}

export function parseWeekStart(
  value: string | undefined,
  now: Date = new Date(),
): Date {
  if (value && isValidIsoDate(value)) {
    return startOfWeekMonday(new Date(`${value}T00:00:00.000Z`));
  }
  return startOfWeekMonday(now);
}

export function addWeeks(date: Date, delta: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + delta * 7);
  return next;
}

export function weekIso(date: Date): string {
  return localCalendarDateIso(date);
}

export type ScheduleDay = {
  date: Date;
  isoDate: string;
  weekday: number;
};

export function getWeekDays(weekStart: Date): ScheduleDay[] {
  const days: ScheduleDay[] = [];
  for (let index = 0; index < 7; index++) {
    const date = new Date(weekStart);
    date.setUTCDate(date.getUTCDate() + index);
    days.push({
      date,
      isoDate: date.toISOString().slice(0, 10),
      weekday: date.getUTCDay(),
    });
  }
  return days;
}

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function timesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return (
    toMinutes(startA) < toMinutes(endB) && toMinutes(startB) < toMinutes(endA)
  );
}

export type ConflictCandidate = {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  trainerId: string | null;
};

// Returns ids of slots that overlap another slot on the same weekday for the
// same trainer. Room conflicts are out of scope (courses have no room field).
export function findTrainerConflictIds(
  slots: ConflictCandidate[],
): Set<string> {
  const conflicting = new Set<string>();
  for (let first = 0; first < slots.length; first++) {
    const a = slots[first]!;
    if (!a.trainerId) continue;
    for (let second = first + 1; second < slots.length; second++) {
      const b = slots[second]!;
      if (!b.trainerId || a.trainerId !== b.trainerId) continue;
      if (a.weekday !== b.weekday) continue;
      if (timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
        conflicting.add(a.id);
        conflicting.add(b.id);
      }
    }
  }
  return conflicting;
}
