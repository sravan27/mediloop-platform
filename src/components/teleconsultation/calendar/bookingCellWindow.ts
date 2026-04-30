import { addMinutes } from "date-fns";

export const BOOKING_CELL_MINUTES = 15;

export function getBookingCellEnd(cellStart: Date): Date {
  return addMinutes(cellStart, BOOKING_CELL_MINUTES);
}

export function isBookingCellStillOpen(
  cellStart: Date,
  now: Date = new Date(),
): boolean {
  return getBookingCellEnd(cellStart).getTime() > now.getTime();
}
