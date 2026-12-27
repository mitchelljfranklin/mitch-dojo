// Calendar-day difference between an expiry date (stored UTC midnight) and
// today in the server's local day. Positive = expires in N days, negative =
// expired N days ago, 0 = today.
export function verificationExpiryDayOffset(
  expiresAt: Date,
  now: Date = new Date(),
): number {
  const target = Date.UTC(
    expiresAt.getUTCFullYear(),
    expiresAt.getUTCMonth(),
    expiresAt.getUTCDate(),
  );
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}
