import { postgresService } from "../../../shared/services/postgresService.ts";
import { TeleconsultationRescheduleError } from "./teleconsultationRescheduleErrors.ts";
import { assertRequestedSlotScheduleRules } from "./teleconsultationScheduleValidation.ts";
import {
  canRequesterRescheduleAtTime,
  consultationStatusAllowsNewRescheduleRequest,
  DEFAULT_RESCHEDULE_CUTOFF_MINUTES,
} from "./teleconsultationRescheduleEligibility.ts";

export { TeleconsultationRescheduleError } from "./teleconsultationRescheduleErrors.ts";

function assertCutoff(params: {
  appointmentStartsAt: Date;
  appointmentEndsAt: Date;
  now: Date;
  requesterRole: RequesterRole;
  cutoffMinutes: number;
}) {
  const canReschedule = canRequesterRescheduleAtTime({
    requesterRole: params.requesterRole,
    startsAt: params.appointmentStartsAt,
    endsAt: params.appointmentEndsAt,
    now: params.now,
    cutoffMinutes: params.cutoffMinutes,
  });
  if (!canReschedule) {
    throw new TeleconsultationRescheduleError(
      "RESCHEDULE_CUTOFF_REACHED",
      "This consultation is too soon to reschedule online.",
    );
  }
}

async function doctorHasOverlap(
  doctorId: string,
  excludeTeleconsultationId: string,
  start: Date,
  end: Date,
): Promise<boolean> {
  const r = await postgresService.query(
    `SELECT t.id
     FROM public.teleconsultations t
     WHERE t.doctor_id = $1::uuid
       AND t.id <> $2::uuid
       AND t.status IN ('pending'::teleconsultation_status, 'confirmed'::teleconsultation_status)
       AND t.start_time < $4::timestamptz
       AND t.end_time > $3::timestamptz
     LIMIT 1`,
    [doctorId, excludeTeleconsultationId, start.toISOString(), end.toISOString()],
  );
  return r.rows.length > 0;
}

export type RequesterRole = "patient" | "doctor";

export interface TeleconsultationRowForReschedule {
  id: string;
  patient_id: string;
  doctor_id: string;
  professional_tenant_id: string | null;
  attribution_status: string | null;
  status: string;
  start_time: Date;
  end_time: Date;
  reason: string | null;
}

export async function loadTeleconsultationForReschedule(
  teleconsultationId: string,
): Promise<TeleconsultationRowForReschedule | null> {
  const r = await postgresService.query(
    `SELECT t.id::text AS id,
            t.patient_id::text AS patient_id,
            t.doctor_id::text AS doctor_id,
            t.professional_tenant_id::text AS professional_tenant_id,
            t.attribution_status::text AS attribution_status,
            t.status::text AS status,
            t.start_time,
            t.end_time,
            t.reason::text AS reason
     FROM public.teleconsultations t
     WHERE t.id = $1::uuid
     LIMIT 1`,
    [teleconsultationId],
  );
  const row = r.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    patient_id: String(row.patient_id),
    doctor_id: String(row.doctor_id),
    professional_tenant_id: row.professional_tenant_id != null
      ? String(row.professional_tenant_id)
      : null,
    attribution_status: row.attribution_status != null
      ? String(row.attribution_status)
      : null,
    status: String(row.status ?? ""),
    start_time: new Date(row.start_time as string),
    end_time: new Date(row.end_time as string),
    reason: row.reason != null ? String(row.reason) : null,
  };
}

function assertAttributed(tc: TeleconsultationRowForReschedule) {
  if (
    !tc.professional_tenant_id ||
    String(tc.attribution_status) !== "attributed"
  ) {
    throw new TeleconsultationRescheduleError(
      "legacy_row_not_mutable",
      "This consultation cannot be rescheduled from the workspace flow.",
    );
  }
}

function assertRequester(
  tc: TeleconsultationRowForReschedule,
  userId: string,
  role: RequesterRole,
) {
  if (role === "patient" && tc.patient_id !== userId) {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (role === "doctor" && tc.doctor_id !== userId) {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
}

function assertStatus(tc: TeleconsultationRowForReschedule) {
  const s = tc.status.toLowerCase();
  const now = new Date();

  if (s === "cancelled") {
    throw new TeleconsultationRescheduleError(
      "APPOINTMENT_NOT_RESCHEDULABLE",
      "Cancelled consultations cannot be rescheduled.",
    );
  }
  if (consultationStatusAllowsNewRescheduleRequest(tc.status, tc.end_time, now)) {
    return;
  }
  if (s === "completed") {
    throw new TeleconsultationRescheduleError(
      "APPOINTMENT_NOT_RESCHEDULABLE",
      "This consultation has ended and can no longer be rescheduled online.",
    );
  }

  throw new TeleconsultationRescheduleError(
    "APPOINTMENT_NOT_RESCHEDULABLE",
    "Only pending or confirmed consultations can be rescheduled.",
  );
}

export async function createRescheduleRequest(params: {
  teleconsultationId: string;
  requesterUserId: string;
  requesterRole: RequesterRole;
  requestedStart: Date;
  requestedEnd: Date;
  reason?: string | null;
}): Promise<{ id: string }> {
  const tc = await loadTeleconsultationForReschedule(params.teleconsultationId);
  if (!tc) {
    throw new TeleconsultationRescheduleError(
      "APPOINTMENT_NOT_FOUND",
      "Consultation not found.",
    );
  }
  assertAttributed(tc);
  assertStatus(tc);
  assertRequester(tc, params.requesterUserId, params.requesterRole);

  assertCutoff({
    appointmentStartsAt: tc.start_time,
    appointmentEndsAt: tc.end_time,
    now: new Date(),
    requesterRole: params.requesterRole,
    cutoffMinutes: DEFAULT_RESCHEDULE_CUTOFF_MINUTES,
  });

  const oldMs = tc.end_time.getTime() - tc.start_time.getTime();
  const newMs = params.requestedEnd.getTime() - params.requestedStart.getTime();
  if (oldMs !== newMs || newMs <= 0) {
    throw new TeleconsultationRescheduleError(
      "INVALID_DURATION",
      "Rescheduled slot must keep the same duration as the original booking.",
    );
  }

  await assertRequestedSlotScheduleRules({
    doctorId: tc.doctor_id,
    consultationReason: tc.reason,
    windowStart: params.requestedStart,
    windowEnd: params.requestedEnd,
  });

  if (
    await doctorHasOverlap(
      tc.doctor_id,
      tc.id,
      params.requestedStart,
      params.requestedEnd,
    )
  ) {
    throw new TeleconsultationRescheduleError(
      "DOCTOR_DOUBLE_BOOKED",
      "That time is no longer available.",
    );
  }

  const pending = await postgresService.query(
    `SELECT id FROM public.teleconsultation_reschedule_requests
     WHERE teleconsultation_id = $1::uuid AND status = 'pending'
     LIMIT 1`,
    [tc.id],
  );
  if (pending.rows.length > 0) {
    throw new TeleconsultationRescheduleError(
      "RESCHEDULE_REQUEST_PENDING",
      "A reschedule request is already pending for this consultation.",
    );
  }

  const ins = await postgresService.query(
    `INSERT INTO public.teleconsultation_reschedule_requests (
       teleconsultation_id, tenant_id,
       requested_by_user_id, requested_by_role,
       old_start_time, old_end_time,
       requested_start_time, requested_end_time,
       status, reason
     ) VALUES (
       $1::uuid, $2::uuid,
       $3::uuid, $4,
       $5::timestamptz, $6::timestamptz,
       $7::timestamptz, $8::timestamptz,
       'pending', $9
     )
     RETURNING id::text AS id`,
    [
      tc.id,
      tc.professional_tenant_id!,
      params.requesterUserId,
      params.requesterRole,
      tc.start_time.toISOString(),
      tc.end_time.toISOString(),
      params.requestedStart.toISOString(),
      params.requestedEnd.toISOString(),
      params.reason?.trim() || null,
    ],
  );

  return { id: String((ins.rows[0] as { id?: string }).id) };
}

export async function approveRescheduleRequest(params: {
  teleconsultationId: string;
  requestId: string;
  approverUserId: string;
  approverRole: RequesterRole;
  decisionReason?: string | null;
}): Promise<void> {
  const tc = await loadTeleconsultationForReschedule(params.teleconsultationId);
  if (!tc) {
    throw new TeleconsultationRescheduleError(
      "APPOINTMENT_NOT_FOUND",
      "Consultation not found.",
    );
  }
  assertAttributed(tc);

  const req = await postgresService.query(
    `SELECT id::text AS id, status::text AS status,
            requested_by_user_id::text AS requested_by_user_id,
            requested_by_role::text AS requested_by_role,
            requested_start_time, requested_end_time
     FROM public.teleconsultation_reschedule_requests
     WHERE id = $1::uuid AND teleconsultation_id = $2::uuid
     LIMIT 1`,
    [params.requestId, params.teleconsultationId],
  );
  const row = req.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    throw new TeleconsultationRescheduleError(
      "NOT_FOUND",
      "Reschedule request not found.",
    );
  }
  if (String(row.status) !== "pending") {
    throw new TeleconsultationRescheduleError(
      "INVALID_STATE",
      "This reschedule request is no longer pending.",
    );
  }

  const requestedBy = String(row.requested_by_role) as RequesterRole;
  if (requestedBy === params.approverRole) {
    throw new TeleconsultationRescheduleError(
      "NOT_AUTHORIZED",
      "You cannot approve your own reschedule request.",
    );
  }
  if (requestedBy === "patient" && params.approverRole !== "doctor") {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (requestedBy === "doctor" && params.approverRole !== "patient") {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (requestedBy === "patient" && tc.doctor_id !== params.approverUserId) {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (requestedBy === "doctor" && tc.patient_id !== params.approverUserId) {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }

  const ns = new Date(row.requested_start_time as string);
  const ne = new Date(row.requested_end_time as string);

  await assertRequestedSlotScheduleRules({
    doctorId: tc.doctor_id,
    consultationReason: tc.reason,
    windowStart: ns,
    windowEnd: ne,
  });

  if (await doctorHasOverlap(tc.doctor_id, tc.id, ns, ne)) {
    throw new TeleconsultationRescheduleError(
      "DOCTOR_DOUBLE_BOOKED",
      "That time is no longer available.",
    );
  }

  await postgresService.query(
    `UPDATE public.teleconsultations
     SET start_time = $1::timestamptz,
         end_time = $2::timestamptz,
         updated_at = NOW()
     WHERE id = $3::uuid`,
    [ns.toISOString(), ne.toISOString(), tc.id],
  );

  await postgresService.query(
    `UPDATE public.teleconsultation_reschedule_requests
     SET status = 'approved',
         approved_by_user_id = $2::uuid,
         decision_reason = $3,
         decided_at = NOW(),
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [
      params.requestId,
      params.approverUserId,
      params.decisionReason?.trim() || null,
    ],
  );
}

export async function denyRescheduleRequest(params: {
  teleconsultationId: string;
  requestId: string;
  denierUserId: string;
  denierRole: RequesterRole;
  decisionReason?: string | null;
}): Promise<void> {
  const tc = await loadTeleconsultationForReschedule(params.teleconsultationId);
  if (!tc) {
    throw new TeleconsultationRescheduleError(
      "APPOINTMENT_NOT_FOUND",
      "Consultation not found.",
    );
  }
  assertAttributed(tc);

  const req = await postgresService.query(
    `SELECT id::text AS id, status::text AS status,
            requested_by_role::text AS requested_by_role
     FROM public.teleconsultation_reschedule_requests
     WHERE id = $1::uuid AND teleconsultation_id = $2::uuid
     LIMIT 1`,
    [params.requestId, params.teleconsultationId],
  );
  const row = req.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    throw new TeleconsultationRescheduleError(
      "NOT_FOUND",
      "Reschedule request not found.",
    );
  }
  if (String(row.status) !== "pending") {
    throw new TeleconsultationRescheduleError(
      "INVALID_STATE",
      "This reschedule request is no longer pending.",
    );
  }

  const requestedBy = String(row.requested_by_role) as RequesterRole;
  if (requestedBy === params.denierRole) {
    throw new TeleconsultationRescheduleError(
      "NOT_AUTHORIZED",
      "You cannot deny your own reschedule request.",
    );
  }
  if (requestedBy === "patient" && params.denierRole !== "doctor") {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (requestedBy === "doctor" && params.denierRole !== "patient") {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (requestedBy === "patient" && tc.doctor_id !== params.denierUserId) {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }
  if (requestedBy === "doctor" && tc.patient_id !== params.denierUserId) {
    throw new TeleconsultationRescheduleError("NOT_AUTHORIZED", "Not allowed.");
  }

  await postgresService.query(
    `UPDATE public.teleconsultation_reschedule_requests
     SET status = 'denied',
         denied_by_user_id = $2::uuid,
         decision_reason = $3,
         decided_at = NOW(),
         updated_at = NOW()
     WHERE id = $1::uuid`,
    [
      params.requestId,
      params.denierUserId,
      params.decisionReason?.trim() || null,
    ],
  );
}
