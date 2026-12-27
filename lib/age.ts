export const ADULT_AGE = 18;

// Dates of birth are stored as UTC midnight of the calendar date; compare them
// against the current calendar day in the server's configured dojo timezone.
export function calculateAge(
  dateOfBirth: Date,
  now: Date = new Date(),
): number {
  const birthYear = dateOfBirth.getUTCFullYear();
  const birthMonth = dateOfBirth.getUTCMonth() + 1;
  const birthDay = dateOfBirth.getUTCDate();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();

  let age = currentYear - birthYear;
  if (
    currentMonth < birthMonth ||
    (currentMonth === birthMonth && currentDay < birthDay)
  ) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function isAdult(dateOfBirth: Date, now: Date = new Date()): boolean {
  return calculateAge(dateOfBirth, now) >= ADULT_AGE;
}
