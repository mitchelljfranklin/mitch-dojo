import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTrialBooking: vi.fn(),
  logSystemAudit: vi.fn(),
  redirect: vi.fn(),
  getTranslations: vi.fn(),
  getCommunicationsSettings: vi.fn(),
  getOrganizationSettings: vi.fn(),
  sendEmail: vi.fn(),
  sendBookingStaffAlert: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: () => "203.0.113.10",
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: () => true,
}));
vi.mock("@/lib/db/trials", () => ({
  createTrialBooking: mocks.createTrialBooking,
}));
vi.mock("@/lib/db/audit", () => ({
  logSystemAudit: mocks.logSystemAudit,
  AUDIT_ACTIONS: { WEBSITE_BOOKING: "WEBSITE_BOOKING" },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: mocks.getTranslations,
}));
vi.mock("@/lib/settings", () => ({
  getCommunicationsSettings: mocks.getCommunicationsSettings,
  getOrganizationSettings: mocks.getOrganizationSettings,
}));
vi.mock("@/lib/email/mailer", () => ({
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/lib/email/booking-staff-alert", () => ({
  sendBookingStaffAlert: mocks.sendBookingStaffAlert,
}));

const { submitBookingAction } = await import("./actions");

function bookingForm(session: string, email = "prospect@example.test") {
  const form = new FormData();
  form.set("bookingFor", "adult");
  form.set("firstName", "Ada");
  form.set("lastName", "Lovelace");
  form.set("email", email);
  form.set("locationId", "loc-1");
  form.set("disciplineId", "disc-1");
  form.set("session", session);
  return form;
}

const redirectSignal = new Error("NEXT_REDIRECT");

beforeEach(() => {
  vi.resetAllMocks();
  mocks.redirect.mockImplementation(() => {
    throw redirectSignal;
  });
  mocks.logSystemAudit.mockResolvedValue(undefined);
  mocks.createTrialBooking.mockResolvedValue({
    outcome: "created",
    studentId: "student-1",
    sessionCourseName: "Real Course",
    sessionDate: "2026-12-31",
    sessionStartTime: "18:00",
  });
  mocks.getTranslations.mockResolvedValue((key: string) => key);
  mocks.getCommunicationsSettings.mockResolvedValue({
    bookingConfirmationsEnabled: true,
    bookingStaffAlertsEnabled: true,
    bookingStaffAlertRecipients: [],
  });
  mocks.getOrganizationSettings.mockResolvedValue({
    name: "Northside Dojo",
    defaultLocale: "en",
  });
  mocks.sendEmail.mockResolvedValue({
    ok: true,
    subject: "Booking",
    notificationLogId: "log-1",
  });
  mocks.sendBookingStaffAlert.mockResolvedValue(undefined);
});

describe("submitBookingAction", () => {
  it("ignores client-supplied class metadata and uses the server-resolved session", async () => {
    await expect(
      submitBookingAction(
        bookingForm("session-1|Fake Course|1999-01-01|00:00"),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.createTrialBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "session-1",
        sessionDate: null,
        sessionCourseName: null,
      }),
    );
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "prospect@example.test",
      "booking",
      expect.objectContaining({
        className: "Real Course",
      }),
      expect.objectContaining({ assessmentId: "booking:student-1" }),
    );
    expect(mocks.sendEmail.mock.calls[0]![2].classTime).toContain("2026");
    expect(mocks.sendBookingStaffAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionCourseName: "Real Course",
        sessionDate: "2026-12-31",
        sessionStartTime: "18:00",
      }),
    );
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/book?booked=1&class=session-1&confirmEmail=1",
    );
  });

  it("rejects over-long email, ids and session payloads before booking", async () => {
    for (const formData of [
      bookingForm("session-1", "x".repeat(255) + "@example.com"),
      (() => {
        const data = bookingForm("session-1");
        data.set("locationId", "x".repeat(65));
        return data;
      })(),
      bookingForm("x".repeat(201)),
    ]) {
      await expect(submitBookingAction(formData)).rejects.toThrow(
        "NEXT_REDIRECT",
      );
      expect(mocks.redirect).toHaveBeenLastCalledWith("/book?error=invalid");
    }
    expect(mocks.createTrialBooking).not.toHaveBeenCalled();
  });

  it("normalizes the booking email to lowercase before storing or emailing", async () => {
    await expect(
      submitBookingAction(bookingForm("session-1", "  Prospect@Example.TEST ")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.createTrialBooking).toHaveBeenCalledWith(
      expect.objectContaining({ email: "prospect@example.test" }),
    );
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      "prospect@example.test",
      "booking",
      expect.any(Object),
      expect.any(Object),
    );
  });

  it("still redirects successfully when post-booking side effects fail", async () => {
    mocks.logSystemAudit.mockRejectedValue(new Error("audit down"));
    mocks.sendBookingStaffAlert.mockRejectedValue(new Error("staff mail down"));

    await expect(
      submitBookingAction(bookingForm("session-1|Fake|1999-01-01|00:00")),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith(
      "/book?booked=1&class=session-1&confirmEmail=1",
    );
  });

  it("redirects successfully when notification settings cannot be loaded", async () => {
    mocks.getCommunicationsSettings.mockRejectedValue(
      new Error("settings unavailable"),
    );

    await expect(submitBookingAction(bookingForm("session-1"))).rejects.toThrow(
      "NEXT_REDIRECT",
    );

    expect(mocks.redirect).toHaveBeenCalledWith(
      "/book?booked=1&class=session-1",
    );
  });
});
