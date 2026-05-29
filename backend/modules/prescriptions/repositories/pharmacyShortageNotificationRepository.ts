import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  PatientShortageChoice,
  PatientShortageNotificationView,
  PharmacyShortageNotification,
  PharmacyShortageReason,
} from "../types/pharmacyShortageNotification.ts";

type Querier = Pick<QueryRunner, "query">;

const COLUMNS = `
  id,
  pharmacy_tenant_id,
  prescription_id,
  pharmacy_order_id,
  pharmacy_order_item_id,
  prescription_item_id,
  patient_user_id,
  status,
  reason,
  pharmacist_message,
  expected_restock_date,
  patient_choice_requested,
  patient_choice,
  sent_at,
  acknowledged_at,
  created_by_user_id,
  created_at,
  updated_at
`;

function rowToRecord(row: Record<string, unknown>): PharmacyShortageNotification {
  return {
    id: String(row.id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    prescriptionId: String(row.prescription_id),
    pharmacyOrderId: row.pharmacy_order_id != null
      ? String(row.pharmacy_order_id)
      : null,
    pharmacyOrderItemId: row.pharmacy_order_item_id != null
      ? String(row.pharmacy_order_item_id)
      : null,
    prescriptionItemId: String(row.prescription_item_id),
    patientUserId: String(row.patient_user_id),
    status: String(row.status) as PharmacyShortageNotification["status"],
    reason: String(row.reason) as PharmacyShortageReason,
    pharmacistMessage: row.pharmacist_message != null
      ? String(row.pharmacist_message)
      : null,
    expectedRestockDate: row.expected_restock_date != null
      ? String(row.expected_restock_date).slice(0, 10)
      : null,
    patientChoiceRequested: Boolean(row.patient_choice_requested),
    patientChoice: row.patient_choice != null
      ? String(row.patient_choice) as PatientShortageChoice
      : null,
    sentAt: row.sent_at != null ? String(row.sent_at) : null,
    acknowledgedAt: row.acknowledged_at != null
      ? String(row.acknowledged_at)
      : null,
    createdByUserId: String(row.created_by_user_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class PharmacyShortageNotificationRepository {
  async insertSent(
    input: {
      pharmacyTenantId: string;
      prescriptionId: string;
      pharmacyOrderId: string | null;
      pharmacyOrderItemId: string | null;
      prescriptionItemId: string;
      patientUserId: string;
      reason: PharmacyShortageReason;
      pharmacistMessage: string | null;
      expectedRestockDate: string | null;
      patientChoiceRequested: boolean;
      createdByUserId: string;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageNotification> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_shortage_notifications (
         pharmacy_tenant_id,
         prescription_id,
         pharmacy_order_id,
         pharmacy_order_item_id,
         prescription_item_id,
         patient_user_id,
         status,
         reason,
         pharmacist_message,
         expected_restock_date,
         patient_choice_requested,
         sent_at,
         created_by_user_id
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         'sent', $7, $8, $9, $10,
         now(), $11
       )
       RETURNING ${COLUMNS}`,
      [
        input.pharmacyTenantId,
        input.prescriptionId,
        input.pharmacyOrderId,
        input.pharmacyOrderItemId,
        input.prescriptionItemId,
        input.patientUserId,
        input.reason,
        input.pharmacistMessage,
        input.expectedRestockDate,
        input.patientChoiceRequested,
        input.createdByUserId,
      ],
    );
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async listByPharmacyPrescription(
    pharmacyTenantId: string,
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageNotification[]> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM pharmacy_shortage_notifications
        WHERE pharmacy_tenant_id = $1
          AND prescription_id = $2
        ORDER BY created_at DESC`,
      [pharmacyTenantId, prescriptionId],
    );
    return rows.map((r) => rowToRecord(r as Record<string, unknown>));
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageNotification | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM pharmacy_shortage_notifications
        WHERE id = $1`,
      [id],
    );
    if (!rows.length) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async listPatientViewsByOrderId(
    patientUserId: string,
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<PatientShortageNotificationView[]> {
    const { rows } = await runner.query(
      `SELECT n.*,
              pi.medication_name,
              pi.medication_code,
              pi.medication_code_system
         FROM pharmacy_shortage_notifications n
         JOIN prescription_items pi ON pi.id = n.prescription_item_id
         JOIN pharmacy_orders o ON o.id = n.pharmacy_order_id
        WHERE n.patient_user_id = $1
          AND n.pharmacy_order_id = $2
          AND o.patient_id = $1
          AND n.status IN ('sent', 'acknowledged')
        ORDER BY n.created_at DESC`,
      [patientUserId, orderId],
    );
    return rows.map((row) => {
      const base = rowToRecord(row as Record<string, unknown>);
      return {
        ...base,
        medicationName: String((row as Record<string, unknown>).medication_name),
        medicationCode: String((row as Record<string, unknown>).medication_code),
        medicationCodeSystem: String(
          (row as Record<string, unknown>).medication_code_system,
        ),
      };
    });
  }

  async listPatientViewsByPrescriptionForOpenOrder(
    patientUserId: string,
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<PatientShortageNotificationView[]> {
    const { rows } = await runner.query(
      `SELECT n.*,
              pi.medication_name,
              pi.medication_code,
              pi.medication_code_system
         FROM pharmacy_shortage_notifications n
         JOIN prescription_items pi ON pi.id = n.prescription_item_id
        WHERE n.patient_user_id = $1
          AND n.prescription_id = $2
          AND n.status IN ('sent', 'acknowledged')
        ORDER BY n.created_at DESC`,
      [patientUserId, prescriptionId],
    );
    return rows.map((row) => {
      const base = rowToRecord(row as Record<string, unknown>);
      return {
        ...base,
        medicationName: String((row as Record<string, unknown>).medication_name),
        medicationCode: String((row as Record<string, unknown>).medication_code),
        medicationCodeSystem: String(
          (row as Record<string, unknown>).medication_code_system,
        ),
      };
    });
  }

  async acknowledgePatientChoice(
    id: string,
    patientUserId: string,
    patientChoice: PatientShortageChoice,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageNotification | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_shortage_notifications
          SET status = 'acknowledged',
              patient_choice = $3,
              acknowledged_at = now(),
              updated_at = now()
        WHERE id = $1
          AND patient_user_id = $2
          AND status = 'sent'
          AND patient_choice_requested = true
        RETURNING ${COLUMNS}`,
      [id, patientUserId, patientChoice],
    );
    if (!rows.length) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }
}

export const pharmacyShortageNotificationRepository =
  new PharmacyShortageNotificationRepository();
