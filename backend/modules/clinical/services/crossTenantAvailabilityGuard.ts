/**
 * Slice 9c — Cross-tenant availability conflict guard.
 *
 * A doctor that works at multiple workplaces (their own cabinet + an
 * invited clinic, for example) must not have overlapping availability or
 * teleconsultation bookings across those tenants. Otherwise patients in
 * tenant A could book a slot the doctor is already serving in tenant B.
 *
 * This module exposes:
 *   - `slotsOverlap(a, b)`  : pure helper for two HH:MM time ranges on
 *     the same `day_of_week`. Easy to unit-test.
 *   - `assertNoAvailabilityConflict(...)` : DB-aware check that scans
 *     every other availability row for the doctor (regardless of
 *     tenant_id, including legacy NULLs) and refuses on overlap.
 *   - `assertNoBookingConflict(...)`     : DB-aware check that scans
 *     the doctor's existing teleconsultations and refuses on overlap.
 *
 * Both DB-aware functions return `null` when no conflict is found and a
 * structured `ConflictDescription` when one is. Callers convert that to
 * an HTTP 409 with a helpful message.
 *
 * Why a single helper instead of separate code paths per route:
 *   - The same overlap math drives both publication (availability
 *     editors) and bookings (teleconsultation creation), so we want a
 *     single source of truth for the comparison logic.
 *   - The `excludeRowId` parameter lets callers ignore "self" when
 *     editing an existing row (you shouldn't conflict with yourself).
 */

import { postgresService } from "../../../shared/services/postgresService.ts";

/**
 * Local representation of a weekly availability slot. Times use the same
 * `HH:MM` (24-hour) format as `public.doctor_availability.start_time` /
 * `end_time` columns. `dayOfWeek` is 0–6 to match the column.
 */
export interface AvailabilitySlot {
  dayOfWeek: number;
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
}

export interface ConflictDescription {
  /** The conflicting row id in `public.doctor_availability` or `public.teleconsultations`. */
  rowId: string;
  /** Tenant the conflict belongs to (NULL for legacy / unassigned availability rows). */
  tenantId: string | null;
  /** Tenant display name when known — surfaced in the user-facing 409. */
  tenantName: string | null;
  /** Day of week (0–6) of the conflicting slot. */
  dayOfWeek: number | null;
  startTime: string;
  endTime: string;
}

/**
 * Convert "HH:MM" to total minutes from midnight. Returns NaN for malformed
 * input so the caller can refuse cleanly.
 */
export function minutesFromHHMM(value: string | null | undefined): number {
  if (typeof value !== "string") return NaN;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return NaN;
  if (h < 0 || h > 23 || min < 0 || min > 59) return NaN;
  return h * 60 + min;
}

/**
 * True when two same-day slots overlap. Treated as half-open intervals so
 * a slot ending at 12:00 doesn't conflict with one starting at 12:00.
 *
 * Pure: no IO, easy to unit-test.
 */
export function slotsOverlap(a: AvailabilitySlot, b: AvailabilitySlot): boolean {
  if (a.dayOfWeek !== b.dayOfWeek) return false;
  const aStart = minutesFromHHMM(a.startTime);
  const aEnd = minutesFromHHMM(a.endTime);
  const bStart = minutesFromHHMM(b.startTime);
  const bEnd = minutesFromHHMM(b.endTime);
  if (
    !Number.isFinite(aStart) ||
    !Number.isFinite(aEnd) ||
    !Number.isFinite(bStart) ||
    !Number.isFinite(bEnd)
  ) {
    // Malformed input — refuse to claim "no overlap" to be safe.
    return true;
  }
  if (aStart >= aEnd || bStart >= bEnd) {
    // Zero-or-negative-duration slots are nonsense; treat as conflict.
    return true;
  }
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Scan all OTHER availability rows for the same doctor (across every
 * tenant, including legacy NULLs) for an overlapping slot. Returns the
 * first conflict found, or null when the slot is safe to write.
 *
 * Callers pass `excludeRowId` when updating an existing row so it
 * doesn't conflict with itself.
 */
export async function assertNoAvailabilityConflict(args: {
  doctorId: string;
  slot: AvailabilitySlot;
  excludeRowId?: string | null;
}): Promise<ConflictDescription | null> {
  const { doctorId, slot, excludeRowId } = args;

  const r = await postgresService.query(
    `SELECT a.id::text          AS id,
            a.tenant_id::text   AS tenant_id,
            a.day_of_week,
            a.start_time,
            a.end_time,
            t.name              AS tenant_name
     FROM public.doctor_availability a
     LEFT JOIN public.tenants t ON t.id = a.tenant_id
     WHERE a.doctor_id = $1::uuid
       AND a.is_available = true
       AND a.day_of_week = $2::int
       AND ($3::uuid IS NULL OR a.id <> $3::uuid)`,
    [doctorId, slot.dayOfWeek, excludeRowId ?? null],
  );

  for (const row of r.rows as Array<{
    id: string;
    tenant_id: string | null;
    day_of_week: number;
    start_time: string;
    end_time: string;
    tenant_name: string | null;
  }>) {
    const other: AvailabilitySlot = {
      dayOfWeek: row.day_of_week,
      startTime: row.start_time,
      endTime: row.end_time,
    };
    if (slotsOverlap(slot, other)) {
      return {
        rowId: row.id,
        tenantId: row.tenant_id ?? null,
        tenantName: row.tenant_name ?? null,
        dayOfWeek: row.day_of_week,
        startTime: row.start_time,
        endTime: row.end_time,
      };
    }
  }
  return null;
}

/**
 * Scan the doctor's existing teleconsultations for an overlap with the
 * proposed booking window. Used by the teleconsultation booking write
 * to refuse a slot the doctor is already serving in another workplace.
 *
 * `proposedStart` / `proposedEnd` are absolute timestamps (ISO 8601 or
 * anything Postgres can parse). Cancelled/declined consultations are
 * ignored.
 */
export async function assertNoBookingConflict(args: {
  doctorId: string;
  proposedStart: string;
  proposedEnd: string;
  excludeTeleconsultationId?: string | null;
}): Promise<ConflictDescription | null> {
  const { doctorId, proposedStart, proposedEnd, excludeTeleconsultationId } =
    args;

  const r = await postgresService.query(
    `SELECT tc.id::text                          AS id,
            tc.professional_tenant_id::text      AS tenant_id,
            tc.start_time,
            tc.end_time,
            t.name                               AS tenant_name
     FROM public.teleconsultations tc
     LEFT JOIN public.tenants t ON t.id = tc.professional_tenant_id
     WHERE tc.doctor_id = $1::uuid
       AND tc.status IN ('pending', 'confirmed', 'in_progress')
       AND tc.start_time < $3::timestamptz
       AND tc.end_time   > $2::timestamptz
       AND ($4::uuid IS NULL OR tc.id <> $4::uuid)
     LIMIT 1`,
    [doctorId, proposedStart, proposedEnd, excludeTeleconsultationId ?? null],
  );

  if (!r.rows.length) return null;
  const row = r.rows[0] as {
    id: string;
    tenant_id: string | null;
    start_time: string;
    end_time: string;
    tenant_name: string | null;
  };
  return {
    rowId: row.id,
    tenantId: row.tenant_id ?? null,
    tenantName: row.tenant_name ?? null,
    dayOfWeek: null,
    startTime: String(row.start_time),
    endTime: String(row.end_time),
  };
}
