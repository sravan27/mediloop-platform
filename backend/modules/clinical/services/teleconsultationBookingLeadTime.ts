export const BOOKING_SLOT_GRANULARITY_MS = 15 * 60 * 1000;

export function consultationBookingLeadTimeError(
  start: Date,
  now: Date = new Date(),
): string | null {
  if (start.getTime() + BOOKING_SLOT_GRANULARITY_MS <= now.getTime()) {
    return "selected time cell has already ended";
  }
  return null;
}
