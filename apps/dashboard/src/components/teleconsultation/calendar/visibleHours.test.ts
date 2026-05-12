import { describe, expect, it } from "vitest";
import { buildVisibleCalendarSlots } from "./visibleHours";
import type { DoctorAvailability } from "@/types/domain";

describe("buildVisibleCalendarSlots", () => {
  it("includes a 23:45 slot row when availability ends at 24:00 (exclusive)", () => {
    const availability: DoctorAvailability[] = [
      {
        id: "a",
        doctor_id: "d1",
        day_of_week: 1,
        is_available: true,
        start_time: "09:00",
        end_time: "24:00",
        time_slots: [{ startTime: "09:00", endTime: "24:00" }],
      } as DoctorAvailability,
    ];
    const slots = buildVisibleCalendarSlots(availability);
    const last = slots[slots.length - 1];
    expect(last?.hour).toBe(23);
    expect(last?.minute).toBe(45);
    expect(last?.totalMinutes).toBe(23 * 60 + 45);
  });

  it("last slot start before midnight when availability ends at 23:45 exclusive", () => {
    const availability: DoctorAvailability[] = [
      {
        id: "a",
        doctor_id: "d1",
        day_of_week: 1,
        is_available: true,
        start_time: "23:00",
        end_time: "23:45",
        time_slots: [{ startTime: "23:00", endTime: "23:45" }],
      } as DoctorAvailability,
    ];
    const slots = buildVisibleCalendarSlots(availability);
    const last = slots[slots.length - 1];
    /** Exclusive end 23:45 → last 15-min start is 23:30 (slot 23:30–23:45). */
    expect(last?.totalMinutes).toBe(23 * 60 + 30);
  });
});
