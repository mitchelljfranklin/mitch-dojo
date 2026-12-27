import { z } from "zod";

import { isValidIsoDateString } from "@/lib/utils";

// A break is a closure window for one location, or every location when
// locationId is null. Dates are "YYYY-MM-DD" values from the date inputs and
// are stored as UTC midnight, matching ClassSession.date.
const isoDate = z
  .string()
  .trim()
  .refine(isValidIsoDateString, { message: "invalidDate" });

export const calendarBreakSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    locationId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .default("")
      .transform((value) => (value.length > 0 ? value : null)),
    startDate: isoDate,
    endDate: isoDate,
    notes: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default("")
      .transform((value) => (value.length > 0 ? value : null)),
  })
  .refine((input) => input.startDate <= input.endDate, {
    message: "endBeforeStart",
    path: ["endDate"],
  });

export type CalendarBreakInput = z.infer<typeof calendarBreakSchema>;

export const calendarBreakIdSchema = z.object({
  breakId: z.string().trim().min(1).max(64),
});

export const calendarBreakImpactSchema = z
  .object({
    breakId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .default("")
      .transform((value) => (value.length > 0 ? value : null)),
    locationId: z
      .string()
      .trim()
      .max(64)
      .optional()
      .default("")
      .transform((value) => (value.length > 0 ? value : null)),
    startDate: isoDate,
    endDate: isoDate,
  })
  .refine((input) => input.startDate <= input.endDate, {
    message: "endBeforeStart",
    path: ["endDate"],
  });
