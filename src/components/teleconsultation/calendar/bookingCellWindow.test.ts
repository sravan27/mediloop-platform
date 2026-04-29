import { describe, expect, it } from "vitest";
import { isBookingCellStillOpen } from "./bookingCellWindow";

describe("booking cell window", () => {
  it("keeps the current 15-minute cell bookable", () => {
    const cellStart = new Date("2035-01-01T00:30:00");
    const now = new Date("2035-01-01T00:35:00");

    expect(isBookingCellStillOpen(cellStart, now)).toBe(true);
  });

  it("closes a cell exactly when its 15-minute window ends", () => {
    const cellStart = new Date("2035-01-01T00:30:00");
    const now = new Date("2035-01-01T00:45:00");

    expect(isBookingCellStillOpen(cellStart, now)).toBe(false);
  });
});
