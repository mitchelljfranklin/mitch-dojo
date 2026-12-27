export function utcMidnightFromLocalDate(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isUpcomingCalendarBreak(
  entry: { endDate: Date },
  now: Date = new Date(),
): boolean {
  return entry.endDate.getTime() >= utcMidnightFromLocalDate(now);
}

export function filterUpcomingCalendarBreaks<T extends { endDate: Date }>(
  entries: T[],
  now: Date = new Date(),
): T[] {
  return entries.filter((entry) => isUpcomingCalendarBreak(entry, now));
}

export function breakAppliesToLocation(
  entry: { locationId: string | null },
  locationId: string,
): boolean {
  return entry.locationId === null || entry.locationId === locationId;
}
