import { describe, expect, it } from "vitest";
import { canRequesterRescheduleAtTime } from "./rescheduleEligibility";

describe("canRequesterRescheduleAtTime", () => {
  it("allows doctors to reschedule an in-progress consultation", () => {
    expect(
      canRequesterRescheduleAtTime({
        requesterRole: "doctor",
        startsAt: new Date("2035-01-01T10:00:00"),
        endsAt: new Date("2035-01-01T10:45:00"),
        now: new Date("2035-01-01T10:20:00"),
      }),
    ).toBe(true);
  });

  it("keeps the 60-minute cutoff before the consultation starts", () => {
    expect(
      canRequesterRescheduleAtTime({
        requesterRole: "doctor",
        startsAt: new Date("2035-01-01T10:00:00"),
        endsAt: new Date("2035-01-01T10:45:00"),
        now: new Date("2035-01-01T09:30:00"),
      }),
    ).toBe(false);
  });

  it("does not allow patients to reschedule after the consultation has started", () => {
    expect(
      canRequesterRescheduleAtTime({
        requesterRole: "patient",
        startsAt: new Date("2035-01-01T10:00:00"),
        endsAt: new Date("2035-01-01T10:45:00"),
        now: new Date("2035-01-01T10:20:00"),
      }),
    ).toBe(false);
  });
});
