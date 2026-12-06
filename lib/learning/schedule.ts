// Pure helpers for rendering a learner's weekly timetable.

// Monday-first display order; stored weekday values follow Date.getDay().
export const SCHEDULE_WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export type WeekdayGroup<Slot> = {
  weekday: number;
  slots: Slot[];
};

export function groupSlotsByWeekday<
  Slot extends { weekday: number; startTime: string },
>(slots: Slot[]): WeekdayGroup<Slot>[] {
  const groups: WeekdayGroup<Slot>[] = [];
  for (const weekday of SCHEDULE_WEEKDAY_ORDER) {
    const daySlots = slots
      .filter((slot) => slot.weekday === weekday)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    if (daySlots.length > 0) {
      groups.push({ weekday, slots: daySlots });
    }
  }
  return groups;
}
