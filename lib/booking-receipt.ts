// Safe post-booking receipt URL: carries only the public class id (validated
// shape) and the confirmation-email flag — never the prospect's name, email
// or phone. The page re-validates the class id against the live bookable list.
const PUBLIC_CLASS_ID = /^[A-Za-z0-9_-]+$/;

export function buildBookingReceiptPath(input: {
  sessionId: string;
  sessionCourseName: string;
  confirmationEmailSent: boolean;
}): string {
  const params = new URLSearchParams({ booked: "1" });
  if (
    input.sessionId &&
    input.sessionCourseName &&
    PUBLIC_CLASS_ID.test(input.sessionId)
  ) {
    params.set("class", input.sessionId);
  }
  if (input.confirmationEmailSent) {
    params.set("confirmEmail", "1");
  }
  return `/book?${params.toString()}`;
}
