import { z } from "zod";

import {
  EMAIL_MAX_LENGTH,
  ID_MAX_LENGTH,
  NAME_MAX_LENGTH,
} from "@/lib/schemas/limits";
import { isValidIsoDateString } from "@/lib/utils";

export const ATTENDANCE_STATUSES = [
  "PRESENT",
  "LATE",
  "EXCUSED",
  "ABSENT",
] as const;

export type AttendanceStatusValue = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatusValue, string> = {
  PRESENT: "Present",
  LATE: "Late",
  EXCUSED: "Excused",
  ABSENT: "Absent",
};

// Which statuses count towards "trained" for reporting and, later, belt
// eligibility. Late arrivals did train; excused absences did not.
export const TRAINED_STATUSES: readonly AttendanceStatusValue[] = [
  "PRESENT",
  "LATE",
];

export const attendanceEntrySchema = z.object({
  studentId: z.string().min(1).max(ID_MAX_LENGTH),
  status: z.enum(ATTENDANCE_STATUSES),
});

export const sessionNotesSchema = z
  .string()
  .trim()
  .max(1000, "Session notes are too long");

export const attendanceBulkSchema = z.object({
  entries: z
    .array(attendanceEntrySchema)
    .max(200, "Too many attendance entries in one save"),
});

export type AttendanceEntryInput = z.infer<typeof attendanceEntrySchema>;

const isoDate = z
  .string()
  .trim()
  .min(1, "Date is required")
  .refine(isValidIsoDateString, {
    message: "Enter a valid date (YYYY-MM-DD)",
  });

// One manual historical attendance entry (sheet on the student record).
export const pastAttendanceSchema = z.object({
  courseId: z.string().min(1, "Choose a course").max(ID_MAX_LENGTH),
  date: isoDate,
  status: z.enum(ATTENDANCE_STATUSES).default("PRESENT"),
});

export type PastAttendanceInput = z.infer<typeof pastAttendanceSchema>;

// CSV row for the historical attendance import. Status is uppercased here
// and validated against ATTENDANCE_STATUSES by the action so a bad value
// becomes a row-level error naming the row instead of silently defaulting.
export const attendanceCsvRowSchema = z.object({
  date: isoDate,
  course: z.string().trim().min(1, "Course is required").max(80),
  email: z
    .string()
    .trim()
    .max(EMAIL_MAX_LENGTH)
    .optional()
    .default("")
    .transform((value) => value.toLowerCase()),
  firstName: z.string().trim().max(NAME_MAX_LENGTH).optional().default(""),
  lastName: z.string().trim().max(NAME_MAX_LENGTH).optional().default(""),
  status: z
    .string()
    .trim()
    .max(20)
    .optional()
    .default("")
    .transform((value) => value.toUpperCase()),
});

export type AttendanceCsvRow = z.infer<typeof attendanceCsvRowSchema>;
