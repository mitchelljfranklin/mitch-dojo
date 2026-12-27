import { describe, expect, it } from "vitest";

import { buildBookingReceiptPath } from "./booking-receipt";

describe("buildBookingReceiptPath", () => {
  it("keeps only the booked flag, public class id and confirmation flag", () => {
    const path = buildBookingReceiptPath({
      sessionId: "session_123-abc",
      sessionCourseName: "Karate Beginners",
      confirmationEmailSent: true,
    });
    expect(path).toBe("/book?booked=1&class=session_123-abc&confirmEmail=1");
  });

  it("omits the class when it was not chosen and the email flag when unsent", () => {
    expect(
      buildBookingReceiptPath({
        sessionId: "",
        sessionCourseName: "",
        confirmationEmailSent: false,
      }),
    ).toBe("/book?booked=1");
  });

  it("never carries prospect details or an unsafe class value", () => {
    const path = buildBookingReceiptPath({
      sessionId: "Kid Name kid@example.com 0400 000 000",
      sessionCourseName: "Karate",
      confirmationEmailSent: false,
    });
    expect(path).toBe("/book?booked=1");
    expect(path).not.toContain("example.com");
    expect(path).not.toContain("0400");
    expect(path).not.toContain("Kid");
  });
});
