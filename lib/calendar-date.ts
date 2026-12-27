export function localCalendarDateIso(
  date: Date = new Date(),
  offsetDays = 0,
): string {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + offsetDays),
  )
    .toISOString()
    .slice(0, 10);
}

export function calendarDateUtcStart(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

export function utcCalendarDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayCalendarDateUtc(): Date {
  return calendarDateUtcStart(localCalendarDateIso());
}
