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

// Maps the local calendar day of an instant to UTC midnight (the storage
// convention for date-only values). Billing, reminders and previews must use
// this same helper so a day never drifts in non-UTC deployments.
export function localCalendarDateUtcStart(date: Date = new Date()): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

export function utcCalendarDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Real instant of local midnight for the given local calendar day. Use this
// when comparing against timestamp columns (joinedAt, convertedAt, ...) so
// day boundaries follow the deployment timezone rather than UTC.
export function localMidnight(date: Date, offsetDays = 0): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + offsetDays,
  );
}

export function localMonthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function todayCalendarDateUtc(): Date {
  return calendarDateUtcStart(localCalendarDateIso());
}
