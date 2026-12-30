import { z } from "zod";

import { ID_MAX_LENGTH } from "@/lib/schemas/limits";
import { timesOverlap } from "../schedule-week";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .default("")
    .transform((value) => (value.length > 0 ? value : null));

// JS getDay convention: 0 = Sunday … 6 = Saturday.
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const WEEKDAY_LABELS: Record<number, string> = {
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

// Monday-first display order for calendars and pickers.
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const trainingTimeSchema = z.object({
  weekday: z.coerce.number().int().min(0).max(6),
  startTime: z
    .string()
    .regex(TIME_PATTERN, "Start time must be HH:MM (24-hour)"),
  endTime: z.string().regex(TIME_PATTERN, "End time must be HH:MM (24-hour)"),
  // Unchecked boxes are absent from FormData — absent means opted out.
  trialBookable: z.boolean().default(true),
  // Optional trial cap (null = unlimited). Blank input → null.
  capacity: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(9999)])
    .optional()
    .default("")
    .transform((value) => (value === "" ? null : value)),
});

export type TrainingTimeInput = z.infer<typeof trainingTimeSchema>;

export function hasDuplicateTrainingTimeKey(
  trainingTimes: readonly { weekday: number; startTime: string }[],
): boolean {
  const keys = new Set<string>();
  for (const slot of trainingTimes) {
    const key = `${slot.weekday}|${slot.startTime}`;
    if (keys.has(key)) return true;
    keys.add(key);
  }
  return false;
}

export type CourseFormSlot = {
  weekday: number;
  startTime: string;
  endTime: string;
  trialBookable: boolean;
  capacity: number | null;
};

export const DEFAULT_COURSE_SLOT: CourseFormSlot = {
  weekday: 1,
  startTime: "18:00",
  endTime: "19:00",
  trialBookable: true,
  capacity: null,
};

export function initialCourseSlots(
  values: { trainingTimes: CourseFormSlot[] } | undefined,
  defaultWeekday?: number,
): CourseFormSlot[] {
  if (values) {
    return values.trainingTimes.map((slot) => ({
      ...slot,
      trialBookable: slot.trialBookable ?? true,
    }));
  }
  const weekday =
    defaultWeekday !== undefined &&
    WEEKDAY_ORDER.includes(defaultWeekday as (typeof WEEKDAY_ORDER)[number])
      ? defaultWeekday
      : DEFAULT_COURSE_SLOT.weekday;
  return [{ ...DEFAULT_COURSE_SLOT, weekday }];
}

export const courseFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Course name is required")
      .max(80, "Course name must be 80 characters or fewer"),
    description: optionalText(2000),
    locationId: z
      .string()
      .min(1, "Choose a location for this course")
      .max(ID_MAX_LENGTH),
    disciplineId: z
      .string()
      .min(1, "Choose a discipline for this course")
      .max(ID_MAX_LENGTH),
    trainerId: z
      .string()
      .trim()
      .max(ID_MAX_LENGTH)
      .optional()
      .default("")
      .transform((value) => (value.length > 0 ? value : null)),
    isActive: z.boolean().default(true),
    trainingTimes: z
      .array(trainingTimeSchema)
      .max(30, "A course can have at most 30 weekly slots"),
  })
  .refine(
    (data) => data.trainingTimes.every((slot) => slot.startTime < slot.endTime),
    {
      message: "End time must be after start time",
      path: ["trainingTimes"],
    },
  );

export type CourseFormInput = z.infer<typeof courseFormSchema>;

export type TrainerScheduleSlot = {
  courseId: string;
  courseName: string;
  trainerId: string;
  weekday: number;
  startTime: string;
  endTime: string;
};

// Inline schedule hints for the course form: a proposed slot conflicts with
// an existing class (excluding the course being edited) when it is on the
// same weekday and overlaps another scheduled slot for the same trainer.
export function findSlotTrainerConflicts(
  slot: { weekday: number; startTime: string; endTime: string },
  trainerId: string | null,
  existingSlots: TrainerScheduleSlot[],
  excludeCourseId?: string,
): TrainerScheduleSlot[] {
  if (!trainerId) return [];
  if (
    !/^\d{2}:\d{2}$/.test(slot.startTime) ||
    !/^\d{2}:\d{2}$/.test(slot.endTime)
  ) {
    return [];
  }
  return existingSlots.filter(
    (existing) =>
      existing.trainerId === trainerId &&
      existing.courseId !== excludeCourseId &&
      existing.weekday === slot.weekday &&
      timesOverlap(
        slot.startTime,
        slot.endTime,
        existing.startTime,
        existing.endTime,
      ),
  );
}
