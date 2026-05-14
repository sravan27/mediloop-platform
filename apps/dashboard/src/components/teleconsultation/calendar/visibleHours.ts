import type { DoctorAvailability } from "@/types/domain";

const DEFAULT_START_HOUR = 8;
const DEFAULT_END_HOUR = 20;
export const CALENDAR_SLOT_MINUTES = 15;

export type CalendarSlot = {
  hour: number;
  minute: number;
  totalMinutes: number;
  label: string;
};

function parseTimeToMinutes(time: string | undefined): number | null {
  if (!time) return null;
  const [hhRaw, mmRaw = "0"] = time.split(":");
  const hh = Number.parseInt(hhRaw ?? "", 10);
  const mm = Number.parseInt(mmRaw ?? "0", 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

export function buildVisibleCalendarHours(
  availability: DoctorAvailability[],
): number[] {
  const starts: number[] = [];
  const ends: number[] = [];

  for (const day of availability) {
    if (!day.is_available) continue;
    for (const slot of day.time_slots ?? []) {
      const start = parseTimeToMinutes(slot.startTime);
      const end = parseTimeToMinutes(slot.endTime);
      if (start == null || end == null || end <= start) continue;
      starts.push(start);
      ends.push(end);
    }
  }

  if (starts.length === 0 || ends.length === 0) {
    return Array.from(
      { length: DEFAULT_END_HOUR - DEFAULT_START_HOUR + 1 },
      (_, i) => i + DEFAULT_START_HOUR,
    );
  }

  const minHour = Math.max(0, Math.floor(Math.min(...starts) / 60));
  // End 23:59 needs a 23:00 row; end 24:00 also needs 23:00 as the last start row.
  const maxEndHour = Math.min(24, Math.ceil(Math.max(...ends) / 60));
  const maxStartHour = Math.max(minHour, maxEndHour - 1);

  return Array.from(
    { length: maxStartHour - minHour + 1 },
    (_, i) => i + minHour,
  );
}

export function formatSlotLabel(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function buildVisibleCalendarSlots(
  availability: DoctorAvailability[],
): CalendarSlot[] {
  const starts: number[] = [];
  const ends: number[] = [];

  for (const day of availability) {
    if (!day.is_available) continue;
    for (const slot of day.time_slots ?? []) {
      const start = parseTimeToMinutes(slot.startTime);
      const end = parseTimeToMinutes(slot.endTime);
      if (start == null || end == null || end <= start) continue;
      starts.push(start);
      ends.push(end);
    }
  }

  const defaultStart = DEFAULT_START_HOUR * 60;
  const defaultEnd = (DEFAULT_END_HOUR + 1) * 60;
  const startMinute =
    starts.length > 0
      ? Math.floor(Math.min(...starts) / CALENDAR_SLOT_MINUTES) * CALENDAR_SLOT_MINUTES
      : defaultStart;
  const endMinute =
    ends.length > 0
      ? Math.ceil(Math.max(...ends) / CALENDAR_SLOT_MINUTES) * CALENDAR_SLOT_MINUTES
      : defaultEnd;
  const lastStart = Math.min(24 * 60 - CALENDAR_SLOT_MINUTES, endMinute - CALENDAR_SLOT_MINUTES);

  return Array.from(
    { length: Math.max(1, Math.floor((lastStart - startMinute) / CALENDAR_SLOT_MINUTES) + 1) },
    (_, i) => {
      const totalMinutes = startMinute + i * CALENDAR_SLOT_MINUTES;
      const hour = Math.floor(totalMinutes / 60);
      const minute = totalMinutes % 60;
      return {
        hour,
        minute,
        totalMinutes,
        label: formatSlotLabel(hour, minute),
      };
    },
  );
}
