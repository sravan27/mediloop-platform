import { persistNotificationAndPush } from "../../notifications/services/persistNotificationAndPush.ts";

/**
 * Persist a doctor-facing notification and push over in-process WebSockets.
 * Uses `professional_personal` scope (merged in the default notification bell feed).
 */
export async function notifyDoctorPatientConnectionRequested(params: {
  doctorId: string;
  patientId: string;
  patientName: string;
  connectionId: string;
}): Promise<void> {
  const title = "New patient connection request";
  const body =
    `${params.patientName} would like to connect with you as their patient.`;

  try {
    await persistNotificationAndPush({
      recipientUserId: params.doctorId,
      title,
      body,
      data: {
        type: "patient_connection_request",
        connection_id: params.connectionId,
        patient_id: params.patientId,
      },
      event_type: "patient_connection_request",
      scope: { kind: "professional_personal" },
    });
  } catch (e) {
    console.error(
      "[clinical] notifyDoctorPatientConnectionRequested failed:",
      e,
    );
  }
}
