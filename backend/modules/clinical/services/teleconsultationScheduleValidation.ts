import { postgresService } from "../../../shared/services/postgresService.ts";
import { TeleconsultationRescheduleError } from "./teleconsultationRescheduleErrors.ts";
import { consultationBookingLeadTimeError } from "./teleconsultationBookingLeadTime.ts";

const LUX_TZ = "Europe/Luxembourg";

/** Mirrors `appointmentKindFromReason` in clinical routes (tele vs in-person from reason). */
export function appointmentKindFromReason(
  reason: unknown,
): "teleconsultation" | "in-person" {
  const r = typeof reason === "string" ? reason.trim() : "";
  const m = r.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (m) {
    return m[1]?.toLowerCase() === "in-person" ? "in-person" : "teleconsultation";
  }
  if (/in.person|in-person/i.test(r)) return "in-person";
  return "teleconsultation";
}

function doctorAvailabilityTypePredicate(
  alias: string,
  filterType: "teleconsultation" | "in-person",
): string {
  if (filterType === "in-person") {
    return `(${alias}.appointment_type IS NULL OR ${alias}.appointment_type = 'both' OR ${alias}.appointment_type = 'in-person')`;
  }
  return `(${alias}.appointment_type IS NULL OR ${alias}.appointment_type = 'both' OR ${alias}.appointment_type = 'teleconsultation')`;
}

function luxYmd(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LUX_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const mo = parts.find((p) => p.type === "month")?.value ?? "01";
  const da = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${mo}-${da}`;
}

function luxDowSundayZero(d: Date): number {
  const wd = new Intl.DateTimeFormat("en-US", {
    timeZone: LUX_TZ,
    weekday: "short",
  }).format(d);
  const m: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return m[wd] ?? 0;
}

function luxMinutesSinceMidnight(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LUX_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const h = parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
  const mi = parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
  return h * 60 + mi;
}

function parseHHMMToMinutes(t: string | null | undefined): number | null {
  if (!t || typeof t !== "string") return null;
  const s = t.trim();
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const hh = parseInt(m[1]!, 10);
  const mm = parseInt(m[2]!, 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

type MinuteSegment = { start: number; end: number };

function segmentsFromAvailabilityRow(
  row: Record<string, unknown>,
): MinuteSegment[] {
  const segs: MinuteSegment[] = [];
  const mainStart = parseHHMMToMinutes(row.start_time as string | null);
  const mainEnd = parseHHMMToMinutes(row.end_time as string | null);
  if (mainStart != null && mainEnd != null && mainEnd > mainStart) {
    segs.push({ start: mainStart, end: mainEnd });
  }
  const raw = row.additional_time_slots;
  if (raw == null) return segs;
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return segs;
    }
  }
  if (!Array.isArray(parsed)) return segs;
  for (const slot of parsed) {
    if (!slot || typeof slot !== "object") continue;
    const o = slot as Record<string, unknown>;
    const st = typeof o.startTime === "string"
      ? o.startTime
      : typeof o.start_time === "string"
      ? o.start_time
      : null;
    const en = typeof o.endTime === "string"
      ? o.endTime
      : typeof o.end_time === "string"
      ? o.end_time
      : null;
    const a = parseHHMMToMinutes(st);
    const b = parseHHMMToMinutes(en);
    if (a != null && b != null && b > a) segs.push({ start: a, end: b });
  }
  return segs;
}

function windowCoveredByUnion(
  windowStartMin: number,
  windowEndMin: number,
  segments: MinuteSegment[],
): boolean {
  if (windowEndMin <= windowStartMin) return false;
  return segments.some(
    (seg) => seg.start <= windowStartMin && seg.end >= windowEndMin,
  );
}

function isMissingDoctorAvailabilityTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const fields = (error as { fields?: { code?: unknown; message?: unknown } })
    .fields;
  const code = typeof fields?.code === "string" ? fields.code : "";
  const message = typeof fields?.message === "string" ? fields.message : "";
  return (
    code === "42P01" &&
    message.toLowerCase().includes("doctor_availability")
  );
}

function isMissingBankHolidaysTable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const fields = (error as { fields?: { code?: unknown; message?: unknown } })
    .fields;
  const code = typeof fields?.code === "string" ? fields.code : "";
  const message = typeof fields?.message === "string" ? fields.message : "";
  return (
    code === "42P01" &&
    message.toLowerCase().includes("bank_holidays")
  );
}

/** Reject proposed slot only after the selected 15-minute cell has fully ended. */
export function assertRequestedSlotLeadTime(start: Date, now: Date = new Date()) {
  const error = consultationBookingLeadTimeError(start, now);
  if (error) {
    throw new TeleconsultationRescheduleError(
      "BOOKING_LEAD_VIOLATION",
      "The requested time cell has already ended.",
    );
  }
}

export async function assertRequestedSlotAgainstHolidaysLux(params: {
  windowStart: Date;
}): Promise<void> {
  const ymd = luxYmd(params.windowStart);
  try {
    const r = await postgresService.query(
      `SELECT holiday_name::text AS holiday_name
       FROM public.bank_holidays
       WHERE holiday_date = $1::date
         AND country::text IN ('Luxembourg', 'France')
       LIMIT 1`,
      [ymd],
    );
    const name = (r.rows[0] as { holiday_name?: string } | undefined)
      ?.holiday_name;
    if (name) {
      throw new TeleconsultationRescheduleError(
        "BANK_HOLIDAY",
        `No bookings on bank holidays (${name}).`,
      );
    }
  } catch (e) {
    if (e instanceof TeleconsultationRescheduleError) throw e;
    if (isMissingBankHolidaysTable(e)) {
      console.warn(
        "[teleconsultationScheduleValidation] bank_holidays missing; skipping holiday check",
      );
      return;
    }
    throw e;
  }
}

/**
 * Ensures [windowStart, windowEnd) lies within doctor weekly availability for the
 * consultation modality, using Europe/Luxembourg wall clock (aligned with calendar UX).
 * If the doctor has **no** `doctor_availability` rows at all (any day), validation is skipped
 * (legacy). If they publish a calendar but not for this weekday, the slot is rejected.
 */
export async function assertRequestedSlotAgainstDoctorAvailabilityLux(params: {
  doctorId: string;
  consultationReason: string | null | undefined;
  windowStart: Date;
  windowEnd: Date;
}): Promise<void> {
  const kind = appointmentKindFromReason(params.consultationReason);
  const ymdStart = luxYmd(params.windowStart);
  const ymdEnd = luxYmd(params.windowEnd);
  if (ymdStart !== ymdEnd) {
    throw new TeleconsultationRescheduleError(
      "OUTSIDE_AVAILABILITY",
      "Reschedule must stay within a single calendar day.",
    );
  }

  const dow = luxDowSundayZero(params.windowStart);
  const wStart = luxMinutesSinceMidnight(params.windowStart);
  const wEnd = luxMinutesSinceMidnight(params.windowEnd);
  if (wEnd <= wStart) {
    throw new TeleconsultationRescheduleError(
      "OUTSIDE_AVAILABILITY",
      "Invalid time window.",
    );
  }

  const pred = doctorAvailabilityTypePredicate("a", kind);
  let rows: Record<string, unknown>[];
  try {
    const anyConfigured = await postgresService.query(
      `SELECT 1 AS ok
       FROM public.doctor_availability a
       WHERE a.doctor_id = $1::uuid AND a.is_available = true AND ${pred}
       LIMIT 1`,
      [params.doctorId],
    );
    if (anyConfigured.rows.length === 0) {
      return;
    }

    const r = await postgresService.query(
      `SELECT a.day_of_week, a.start_time, a.end_time, a.additional_time_slots,
              a.is_available, a.appointment_type
       FROM public.doctor_availability a
       WHERE a.doctor_id = $1::uuid
         AND a.is_available = true
         AND a.day_of_week = $2
         AND ${pred}`,
      [params.doctorId, dow],
    );
    rows = r.rows as Record<string, unknown>[];
  } catch (e) {
    if (isMissingDoctorAvailabilityTable(e)) {
      console.warn(
        "[teleconsultationScheduleValidation] doctor_availability missing; skipping availability check",
      );
      return;
    }
    throw e;
  }

  if (rows.length === 0) {
    throw new TeleconsultationRescheduleError(
      "OUTSIDE_AVAILABILITY",
      "The doctor has no published hours on this day of the week.",
    );
  }

  const segments: MinuteSegment[] = [];
  for (const row of rows) {
    for (const seg of segmentsFromAvailabilityRow(row)) {
      segments.push(seg);
    }
  }

  if (segments.length === 0) {
    throw new TeleconsultationRescheduleError(
      "OUTSIDE_AVAILABILITY",
      "The doctor has no usable time ranges for this day.",
    );
  }

  if (!windowCoveredByUnion(wStart, wEnd, segments)) {
    throw new TeleconsultationRescheduleError(
      "OUTSIDE_AVAILABILITY",
      "That time is outside the doctor's published availability.",
    );
  }
}

export async function assertRequestedSlotScheduleRules(params: {
  doctorId: string;
  consultationReason: string | null | undefined;
  windowStart: Date;
  windowEnd: Date;
}): Promise<void> {
  assertRequestedSlotLeadTime(params.windowStart);
  await assertRequestedSlotAgainstHolidaysLux({
    windowStart: params.windowStart,
  });
  await assertRequestedSlotAgainstDoctorAvailabilityLux({
    doctorId: params.doctorId,
    consultationReason: params.consultationReason,
    windowStart: params.windowStart,
    windowEnd: params.windowEnd,
  });
}
