import { describe, expect, it } from "vitest";
import {
  canRequesterRescheduleAtTime,
  teleconsultationStatusAllowsDoctorCalendarReschedule,
  RESCHEDULE_CUTOFF_MS,
} from "./rescheduleEligibility";

describe("teleconsultationStatusAllowsDoctorCalendarReschedule", () => {
  const end = new Date("2035-06-01T12:00:00.000Z");

  it("allows pending and confirmed", () => {
    expect(teleconsultationStatusAllowsDoctorCalendarReschedule("pending", end)).toBe(true);
    expect(teleconsultationStatusAllowsDoctorCalendarReschedule("confirmed", end)).toBe(true);
  });

  it("allows completed only before scheduled end", () => {
    const beforeEnd = new Date("2035-06-01T11:00:00.000Z");
    const afterEnd = new Date("2035-06-01T13:00:00.000Z");
    expect(
      teleconsultationStatusAllowsDoctorCalendarReschedule("completed", end, beforeEnd),
    ).toBe(true);
    expect(
      teleconsultationStatusAllowsDoctorCalendarReschedule("completed", end, afterEnd),
    ).toBe(false);
  });

  it("rejects cancelled and unknown statuses", () => {
    expect(teleconsultationStatusAllowsDoctorCalendarReschedule("cancelled", end)).toBe(false);
    expect(teleconsultationStatusAllowsDoctorCalendarReschedule("no_show", end)).toBe(false);
  });
});

describe("canRequesterRescheduleAtTime", () => {
  it("uses 60-minute cutoff for patient requests before start", () => {
    const now = new Date("2035-06-01T10:00:00.000Z");
    const startsAt = new Date(now.getTime() + RESCHEDULE_CUTOFF_MS + 60_000);
    const endsAt = new Date(startsAt.getTime() + 30 * 60_000);
    expect(
      canRequesterRescheduleAtTime({
        requesterRole: "patient",
        startsAt,
        endsAt,
        now,
      }),
    ).toBe(true);
    const tooSoonStart = new Date(now.getTime() + RESCHEDULE_CUTOFF_MS - 60_000);
    expect(
      canRequesterRescheduleAtTime({
        requesterRole: "patient",
        startsAt: tooSoonStart,
        endsAt: new Date(tooSoonStart.getTime() + 30 * 60_000),
        now,
      }),
    ).toBe(false);
  });

  it("allows doctor to reschedule during an in-progress visit window", () => {
    const now = new Date("2035-06-01T10:15:00.000Z");
    const startsAt = new Date("2035-06-01T10:00:00.000Z");
    const endsAt = new Date("2035-06-01T10:30:00.000Z");
    expect(
      canRequesterRescheduleAtTime({
        requesterRole: "doctor",
        startsAt,
        endsAt,
        now,
      }),
    ).toBe(true);
  });
});
