"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { buildBookingReceiptPath } from "@/lib/booking-receipt";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit } from "@/lib/rate-limit";
import { createTrialBooking } from "@/lib/db/trials";
import { logSystemAudit, AUDIT_ACTIONS } from "@/lib/db/audit";
import { formatClassTime } from "@/lib/utils";
import { getTranslations } from "next-intl/server";

import { EMAIL_MAX_LENGTH, ID_MAX_LENGTH } from "@/lib/schemas/limits";

const BOOKINGS_PER_HOUR = 5;

const bookingFormSchema = z.object({
  // Who the trial is for: an adult (the person booking) or a child. In child
  // mode the contact details are the guardian's — stored on both the child
  // and the guardian fields so reminders and portal links reach the family.
  bookingFor: z.enum(["adult", "child"]).default("adult"),
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().min(1, "Last name is required").max(60),
  guardianName: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => value ?? ""),
  guardianRelationship: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => value ?? ""),
  email: z
    .string()
    .trim()
    .max(EMAIL_MAX_LENGTH)
    .optional()
    .default("")
    .refine((value) => value === "" || z.email().safeParse(value).success)
    .transform((value) => value.toLowerCase()),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((value) => value ?? ""),
  locationId: z.string().min(1).max(ID_MAX_LENGTH),
  disciplineId: z.string().min(1).max(ID_MAX_LENGTH),
  session: z.string().max(200).optional().default(""),
  // Honeypot: humans never see or fill this field.
  website: z.string().max(0).optional().default(""),
});

// Public booking submission (no auth). Plain form action: on success we
// redirect to the same page with ?booked=1 (FlashToast pattern for
// post-redirect feedback); failures redirect with an error code.
export async function submitBookingAction(formData: FormData): Promise<void> {
  const requestHeaders = await headers();
  const clientIp = getClientIp(requestHeaders);
  if (!rateLimit("booking", clientIp, BOOKINGS_PER_HOUR)) {
    redirect("/book?error=rate");
  }

  const parsed = bookingFormSchema.safeParse({
    bookingFor: formData.get("bookingFor") ?? "adult",
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    guardianName: formData.get("guardianName") ?? "",
    guardianRelationship: formData.get("guardianRelationship") ?? "",
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
    locationId: formData.get("locationId"),
    disciplineId: formData.get("disciplineId"),
    session: formData.get("session") ?? "",
    website: formData.get("website") ?? "",
  });
  if (!parsed.success || parsed.data.website.length > 0) {
    redirect("/book?error=invalid");
  }
  if (!parsed.data.email && !parsed.data.phone) {
    redirect("/book?error=contact");
  }

  // Only the class-session id is taken from the posted form; the course name,
  // date and start time are always resolved server-side from that session.
  const sessionId = (
    parsed.data.session ? parsed.data.session.split("|")[0] : ""
  )
    .trim()
    .slice(0, 120);

  const result = await createTrialBooking({
    bookingFor: parsed.data.bookingFor,
    firstName: parsed.data.firstName,
    lastName: parsed.data.lastName,
    guardianName:
      parsed.data.bookingFor === "child" ? parsed.data.guardianName : null,
    guardianRelationship:
      parsed.data.bookingFor === "child"
        ? parsed.data.guardianRelationship || null
        : null,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
    locationId: parsed.data.locationId,
    disciplineId: parsed.data.disciplineId,
    sessionDate: null,
    sessionCourseName: null,
    sessionId: sessionId || null,
  }).catch(() => null);
  if (result === null) {
    // Inactive class/discipline or a duplicate race — a friendly error,
    // never an unhandled 500 on a public page.
    redirect("/book?error=invalid");
  }

  if (result.outcome === "full") {
    redirect("/book?error=full");
  }

  if (result.outcome === "duplicate") {
    try {
      await logSystemAudit(
        AUDIT_ACTIONS.WEBSITE_BOOKING,
        "Student",
        undefined,
        { outcome: "duplicate" },
      );
    } catch (error: unknown) {
      console.error(
        "[booking] duplicate audit failed:",
        error instanceof Error ? error.message : String(error),
      );
    }
    redirect("/book?error=exists");
  }

  const sessionCourseName = result.sessionCourseName ?? "";
  const sessionDate = result.sessionDate ?? null;
  const sessionStartTime = result.sessionStartTime ?? null;

  try {
    await logSystemAudit(
      AUDIT_ACTIONS.WEBSITE_BOOKING,
      "Student",
      result.studentId,
      { outcome: result.outcome },
    );
  } catch (error: unknown) {
    console.error(
      "[booking] audit failed:",
      error instanceof Error ? error.message : String(error),
    );
  }

  // Booking confirmation to the prospect and staff alert are best-effort:
  // once the student exists, no notification failure may turn the booking
  // into a 500 (or prompt a retry that duplicates it).
  let confirmationEmailSent = false;
  try {
    const [
      { getCommunicationsSettings },
      { sendEmail },
      { getOrganizationSettings },
    ] = await Promise.all([
      import("@/lib/settings"),
      import("@/lib/email/mailer"),
      import("@/lib/settings"),
    ]);
    const [communications, organization] = await Promise.all([
      getCommunicationsSettings(),
      getOrganizationSettings(),
    ]);
    if (communications.bookingConfirmationsEnabled && parsed.data.email) {
      try {
        const translate = await getTranslations({
          locale: organization.defaultLocale,
          namespace: "Email",
        });
        const classTime =
          formatClassTime(
            sessionDate,
            sessionStartTime,
            translate("at"),
            organization.defaultLocale,
          ) ?? translate("booking.chosenClass");
        const sent = await sendEmail(
          parsed.data.email,
          "booking",
          {
            appName: organization.name,
            studentName:
              `${parsed.data.firstName} ${parsed.data.lastName}`.trim(),
            className: sessionCourseName || translate("booking.trialClass"),
            classTime,
          },
          { assessmentId: `booking:${result.studentId}` },
        );
        confirmationEmailSent = sent.ok;
      } catch (error: unknown) {
        // The email log holds the failure for staff; the booking stands.
        console.error(
          "[booking] confirmation email failed:",
          error instanceof Error ? error.message : String(error),
        );
      }
    }

    const { sendBookingStaffAlert } =
      await import("@/lib/email/booking-staff-alert");
    try {
      await sendBookingStaffAlert({
        studentId: result.studentId,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        bookingFor: parsed.data.bookingFor,
        guardianName:
          parsed.data.bookingFor === "child" ? parsed.data.guardianName : null,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        sessionCourseName: sessionCourseName || null,
        sessionDate,
        sessionStartTime,
      });
    } catch (error: unknown) {
      console.error(
        "[booking] staff alert failed:",
        error instanceof Error ? error.message : String(error),
      );
    }
  } catch (error: unknown) {
    console.error(
      "[booking] notification setup failed:",
      error instanceof Error ? error.message : String(error),
    );
  }

  // Redirect with only non-personal receipt details: the public session id
  // (re-validated against the live class list on the page) and whether the
  // confirmation email was actually sent. No names, emails or phone numbers
  // ever travel in the URL.
  redirect(
    buildBookingReceiptPath({
      sessionId,
      sessionCourseName,
      confirmationEmailSent,
    }),
  );
}
