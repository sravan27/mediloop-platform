import { persistNotificationAndPush } from "../../notifications/services/persistNotificationAndPush.ts";
import { resolvePersonalHealthNotificationScope } from "../../notifications/services/patientPersonalHealthScope.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

function appointmentKindFromReason(reason: unknown): "teleconsultation" | "in-person" {
  const r = typeof reason === "string" ? reason.trim() : "";
  const m = r.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (m) {
    return m[1]?.toLowerCase() === "in-person" ? "in-person" : "teleconsultation";
  }
  if (/in.person|in-person/i.test(r)) return "in-person";
  return "teleconsultation";
}

/** Doctor-facing: pending consultation request (Accept / Decline in UI). */
export async function notifyDoctorConsultationRequestPending(params: {
  doctorId: string;
  patientId: string;
  patientName: string;
  teleconsultationId: string;
  appointmentKind: "teleconsultation" | "in-person";
}): Promise<void> {
  const kindLabel =
    params.appointmentKind === "in-person" ? "in-person visit" : "teleconsultation";
  const title = "Consultation request pending your approval";
  const body =
    `${params.patientName} sent a ${kindLabel} request. Accept or decline from your notifications or Pending list.`;

  try {
    await persistNotificationAndPush({
      recipientUserId: params.doctorId,
      title,
      body,
      data: {
        type: "consultation_request_pending",
        teleconsultation_id: params.teleconsultationId,
        patient_id: params.patientId,
        appointment_kind: params.appointmentKind,
        requires_action: true,
      },
      event_type: "consultation_request_pending",
      scope: { kind: "professional_personal" },
    });
  } catch (e) {
    console.error("[clinical] notifyDoctorConsultationRequestPending failed:", e);
  }
}

/** Patient-facing: doctor confirmed a request or booked/rescheduled a consultation for them. */
export async function notifyPatientConsultationBookedByDoctor(params: {
  patientId: string;
  doctorId: string;
  doctorName: string;
  teleconsultationId: string;
  reason?: string | null;
}): Promise<void> {
  const kind = appointmentKindFromReason(params.reason ?? "");
  const kindLabel = kind === "in-person" ? "An in-person visit" : "A teleconsultation";
  const scope = await resolvePersonalHealthNotificationScope(params.patientId);
  if (!scope) {
    console.warn(
      "[clinical] notifyPatientConsultationBookedByDoctor: no personal_health scope for patient",
      params.patientId,
    );
    return;
  }

  try {
    await persistNotificationAndPush({
      recipientUserId: params.patientId,
      title: `${kindLabel} was booked for you`,
      body: `${params.doctorName} booked a consultation for you.`,
      data: {
        type: "consultation_booked_by_doctor",
        teleconsultation_id: params.teleconsultationId,
        doctor_id: params.doctorId,
        appointment_kind: kind,
      },
      event_type: "consultation_booked_by_doctor",
      scope,
    });
  } catch (e) {
    console.error("[clinical] notifyPatientConsultationBookedByDoctor failed:", e);
  }
}

/** Counterparty must approve or deny a proposed new time (teleconsultation unchanged until approved). */
export async function notifyConsultationReschedulePending(params: {
  recipientUserId: string;
  recipientRole: "doctor" | "patient";
  teleconsultationId: string;
  rescheduleRequestId: string;
  requestedBy: "patient" | "doctor";
  requestedStartIso: string;
  requestedEndIso: string;
  counterpartDisplayName: string;
}): Promise<void> {
  const title = "Consultation reschedule pending your response";
  const body =
    `${params.counterpartDisplayName} proposed a new time. Approve or decline from your notifications.`;

  const data = {
    type: "consultation_reschedule_pending",
    teleconsultation_id: params.teleconsultationId,
    reschedule_request_id: params.rescheduleRequestId,
    requested_by: params.requestedBy,
    requested_start_time: params.requestedStartIso,
    requested_end_time: params.requestedEndIso,
    requires_action: true,
  };

  try {
    if (params.recipientRole === "doctor") {
      await persistNotificationAndPush({
        recipientUserId: params.recipientUserId,
        title,
        body,
        data,
        event_type: "consultation_reschedule_pending",
        scope: { kind: "professional_personal" },
      });
      return;
    }

    const scope = await resolvePersonalHealthNotificationScope(
      params.recipientUserId,
    );
    if (!scope) {
      console.warn(
        "[clinical] notifyConsultationReschedulePending: no personal_health scope for patient",
        params.recipientUserId,
      );
      return;
    }

    await persistNotificationAndPush({
      recipientUserId: params.recipientUserId,
      title,
      body,
      data,
      event_type: "consultation_reschedule_pending",
      scope,
    });
  } catch (e) {
    console.error("[clinical] notifyConsultationReschedulePending failed:", e);
  }
}

/** Informational: reschedule was approved; consultation times were updated. */
export async function notifyConsultationRescheduleApproved(params: {
  recipientUserId: string;
  recipientRole: "doctor" | "patient";
  teleconsultationId: string;
  newStartIso: string;
  newEndIso: string;
  deciderDisplayName: string;
}): Promise<void> {
  const title = "Consultation reschedule approved";
  const body =
    `${params.deciderDisplayName} approved the new time for your consultation.`;

  const data = {
    type: "consultation_reschedule_approved",
    teleconsultation_id: params.teleconsultationId,
    new_start_time: params.newStartIso,
    new_end_time: params.newEndIso,
    requires_action: false,
  };

  try {
    if (params.recipientRole === "doctor") {
      await persistNotificationAndPush({
        recipientUserId: params.recipientUserId,
        title,
        body,
        data,
        event_type: "consultation_reschedule_approved",
        scope: { kind: "professional_personal" },
      });
      return;
    }
    const scope = await resolvePersonalHealthNotificationScope(
      params.recipientUserId,
    );
    if (!scope) return;
    await persistNotificationAndPush({
      recipientUserId: params.recipientUserId,
      title,
      body,
      data,
      event_type: "consultation_reschedule_approved",
      scope,
    });
  } catch (e) {
    console.error("[clinical] notifyConsultationRescheduleApproved failed:", e);
  }
}

export async function notifyConsultationRescheduleDenied(params: {
  recipientUserId: string;
  recipientRole: "doctor" | "patient";
  teleconsultationId: string;
  deciderDisplayName: string;
  decisionReason?: string | null;
}): Promise<void> {
  const title = "Consultation reschedule declined";
  const body = params.decisionReason?.trim()
    ? `${params.deciderDisplayName} declined the proposed time: ${params.decisionReason.trim()}`
    : `${params.deciderDisplayName} declined the proposed time.`;

  const data = {
    type: "consultation_reschedule_denied",
    teleconsultation_id: params.teleconsultationId,
    requires_action: false,
  };

  try {
    if (params.recipientRole === "doctor") {
      await persistNotificationAndPush({
        recipientUserId: params.recipientUserId,
        title,
        body,
        data,
        event_type: "consultation_reschedule_denied",
        scope: { kind: "professional_personal" },
      });
      return;
    }
    const scope = await resolvePersonalHealthNotificationScope(
      params.recipientUserId,
    );
    if (!scope) return;
    await persistNotificationAndPush({
      recipientUserId: params.recipientUserId,
      title,
      body,
      data,
      event_type: "consultation_reschedule_denied",
      scope,
    });
  } catch (e) {
    console.error("[clinical] notifyConsultationRescheduleDenied failed:", e);
  }
}

export async function fetchUserDisplayName(userId: string): Promise<string> {
  const r = await postgresService.query(
    `SELECT COALESCE(NULLIF(TRIM(full_name), ''), email, 'Your doctor') AS name
     FROM auth.users WHERE id = $1::uuid LIMIT 1`,
    [userId],
  );
  const row = r.rows[0] as { name?: string } | undefined;
  return row?.name?.trim() || "Your doctor";
}
