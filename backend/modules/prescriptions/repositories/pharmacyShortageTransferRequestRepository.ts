import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { PharmacyShortageTransferMatchType } from "../types/pharmacyShortageTransferCandidate.ts";
import type {
  PharmacyShortageTransferRequest,
  PharmacyShortageTransferRequestItem,
  PharmacyShortageTransferRequestStatus,
  TargetPharmacyTransferItemView,
} from "../types/pharmacyShortageTransferRequest.ts";

type Querier = Pick<QueryRunner, "query">;

const REQUEST_COLUMNS = `
  id,
  shortage_notification_id,
  prescription_id,
  source_pharmacy_tenant_id,
  target_pharmacy_tenant_id,
  patient_user_id,
  target_inbox_id,
  status,
  transfer_scope,
  match_type,
  distance_km,
  patient_confirmed_at,
  sent_to_target_at,
  target_response_at,
  target_rejection_reason,
  created_by_user_id,
  created_at,
  updated_at
`;

const ITEM_COLUMNS = `
  id,
  transfer_request_id,
  prescription_item_id,
  requested_quantity,
  reason,
  created_at
`;

function rowToRequest(row: Record<string, unknown>): PharmacyShortageTransferRequest {
  return {
    id: String(row.id),
    shortageNotificationId: String(row.shortage_notification_id),
    prescriptionId: String(row.prescription_id),
    sourcePharmacyTenantId: String(row.source_pharmacy_tenant_id),
    targetPharmacyTenantId: String(row.target_pharmacy_tenant_id),
    patientUserId: String(row.patient_user_id),
    targetInboxId: row.target_inbox_id != null ? String(row.target_inbox_id) : null,
    status: String(row.status) as PharmacyShortageTransferRequestStatus,
    transferScope: "remaining_items_only",
    matchType: row.match_type != null
      ? String(row.match_type) as PharmacyShortageTransferMatchType
      : null,
    distanceKm: row.distance_km != null ? Number(row.distance_km) : null,
    patientConfirmedAt: row.patient_confirmed_at != null
      ? String(row.patient_confirmed_at)
      : null,
    sentToTargetAt: row.sent_to_target_at != null
      ? String(row.sent_to_target_at)
      : null,
    targetResponseAt: row.target_response_at != null
      ? String(row.target_response_at)
      : null,
    targetRejectionReason: row.target_rejection_reason != null
      ? String(row.target_rejection_reason)
      : null,
    createdByUserId: row.created_by_user_id != null
      ? String(row.created_by_user_id)
      : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function rowToItem(row: Record<string, unknown>): PharmacyShortageTransferRequestItem {
  return {
    id: String(row.id),
    transferRequestId: String(row.transfer_request_id),
    prescriptionItemId: String(row.prescription_item_id),
    requestedQuantity: row.requested_quantity != null
      ? Number(row.requested_quantity)
      : null,
    reason: row.reason != null ? String(row.reason) : null,
    createdAt: String(row.created_at),
  };
}

export class PharmacyShortageTransferRequestRepository {
  async insertConfirmed(
    input: {
      shortageNotificationId: string;
      prescriptionId: string;
      sourcePharmacyTenantId: string;
      targetPharmacyTenantId: string;
      patientUserId: string;
      matchType: PharmacyShortageTransferMatchType | null;
      distanceKm: number | null;
      createdByUserId: string;
      items: Array<{
        prescriptionItemId: string;
        requestedQuantity: number | null;
        reason: string | null;
      }>;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_shortage_transfer_requests (
         shortage_notification_id,
         prescription_id,
         source_pharmacy_tenant_id,
         target_pharmacy_tenant_id,
         patient_user_id,
         status,
         transfer_scope,
         match_type,
         distance_km,
         patient_confirmed_at,
         sent_to_target_at,
         created_by_user_id
       ) VALUES (
         $1, $2, $3, $4, $5,
         'sent_to_target_pharmacy', 'remaining_items_only', $6, $7,
         now(), now(), $8
       )
       RETURNING ${REQUEST_COLUMNS}`,
      [
        input.shortageNotificationId,
        input.prescriptionId,
        input.sourcePharmacyTenantId,
        input.targetPharmacyTenantId,
        input.patientUserId,
        input.matchType,
        input.distanceKm,
        input.createdByUserId,
      ],
    );
    const request = rowToRequest(rows[0] as Record<string, unknown>);

    for (const item of input.items) {
      await runner.query(
        `INSERT INTO pharmacy_shortage_transfer_request_items (
           transfer_request_id,
           prescription_item_id,
           requested_quantity,
           reason
         ) VALUES ($1, $2, $3, $4)`,
        [
          request.id,
          item.prescriptionItemId,
          item.requestedQuantity,
          item.reason,
        ],
      );
    }

    return request;
  }

  async attachTargetInbox(
    transferRequestId: string,
    targetInboxId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_shortage_transfer_requests
          SET target_inbox_id = $2,
              updated_at = now()
        WHERE id = $1
        RETURNING ${REQUEST_COLUMNS}`,
      [transferRequestId, targetInboxId],
    );
    if (!rows.length) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest | null> {
    const { rows } = await runner.query(
      `SELECT ${REQUEST_COLUMNS}
         FROM pharmacy_shortage_transfer_requests
        WHERE id = $1`,
      [id],
    );
    if (!rows.length) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async findByNotificationForPatient(
    shortageNotificationId: string,
    patientUserId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest | null> {
    const { rows } = await runner.query(
      `SELECT ${REQUEST_COLUMNS}
         FROM pharmacy_shortage_transfer_requests
        WHERE shortage_notification_id = $1
          AND patient_user_id = $2
        ORDER BY created_at DESC
        LIMIT 1`,
      [shortageNotificationId, patientUserId],
    );
    if (!rows.length) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async listItems(
    transferRequestId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequestItem[]> {
    const { rows } = await runner.query(
      `SELECT ${ITEM_COLUMNS}
         FROM pharmacy_shortage_transfer_request_items
        WHERE transfer_request_id = $1
        ORDER BY created_at ASC`,
      [transferRequestId],
    );
    return rows.map((row) => rowToItem(row as Record<string, unknown>));
  }

  async listForTargetPharmacy(
    targetPharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest[]> {
    const { rows } = await runner.query(
      `SELECT ${REQUEST_COLUMNS}
         FROM pharmacy_shortage_transfer_requests
        WHERE target_pharmacy_tenant_id = $1
          AND status IN (
            'sent_to_target_pharmacy',
            'accepted_by_target_pharmacy',
            'rejected_by_target_pharmacy'
          )
        ORDER BY created_at DESC
        LIMIT 100`,
      [targetPharmacyTenantId],
    );
    return rows.map((row) => rowToRequest(row as Record<string, unknown>));
  }

  async listForSourceInbox(
    sourcePharmacyTenantId: string,
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest[]> {
    const { rows } = await runner.query(
      `SELECT ${REQUEST_COLUMNS}
         FROM pharmacy_shortage_transfer_requests
        WHERE source_pharmacy_tenant_id = $1
          AND prescription_id = $2
        ORDER BY created_at DESC`,
      [sourcePharmacyTenantId, prescriptionId],
    );
    return rows.map((row) => rowToRequest(row as Record<string, unknown>));
  }

  async listTargetItemViews(
    transferRequestId: string,
    targetPharmacyTenantId: string,
    runner: Querier = postgresService,
  ): Promise<TargetPharmacyTransferItemView[]> {
    const { rows } = await runner.query(
      `SELECT
         tri.prescription_item_id::text,
         pi.medication_name,
         pi.medication_code,
         pi.medication_code_system,
         tri.requested_quantity,
         tri.reason,
         CASE
           WHEN COALESCE(SUM(GREATEST(
             si.quantity_available - COALESCE(si.quantity_reserved, 0), 0
           )), 0) > 0 THEN 'in_stock'
           ELSE 'unknown'
         END AS estimated_availability
       FROM pharmacy_shortage_transfer_request_items tri
       JOIN prescription_items pi ON pi.id = tri.prescription_item_id
       LEFT JOIN pharmacy_stock_items si
         ON si.pharmacy_tenant_id = $2::uuid
        AND si.medication_code = pi.medication_code
        AND si.medication_code_system = pi.medication_code_system
        AND si.availability_status NOT IN ('not_stocked_anymore', 'discontinued')
       WHERE tri.transfer_request_id = $1::uuid
       GROUP BY
         tri.prescription_item_id,
         pi.medication_name,
         pi.medication_code,
         pi.medication_code_system,
         tri.requested_quantity,
         tri.reason
       ORDER BY pi.medication_name ASC`,
      [transferRequestId, targetPharmacyTenantId],
    );

    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        prescriptionItemId: String(r.prescription_item_id),
        medicationName: String(r.medication_name),
        medicationCode: String(r.medication_code),
        medicationCodeSystem: String(r.medication_code_system),
        requestedQuantity: r.requested_quantity != null
          ? Number(r.requested_quantity)
          : null,
        reason: r.reason != null
          ? String(r.reason) as TargetPharmacyTransferItemView["reason"]
          : null,
        estimatedAvailability: r.estimated_availability != null
          ? String(r.estimated_availability)
          : null,
      };
    });
  }

  async updateStatus(
    id: string,
    fromStatus: PharmacyShortageTransferRequestStatus,
    toStatus: PharmacyShortageTransferRequestStatus,
    extras: {
      targetRejectionReason?: string | null;
    } = {},
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferRequest | null> {
    const { rows } = await runner.query(
      `UPDATE pharmacy_shortage_transfer_requests
          SET status = $3,
              target_response_at = CASE
                WHEN $3 IN ('accepted_by_target_pharmacy', 'rejected_by_target_pharmacy')
                THEN now()
                ELSE target_response_at
              END,
              target_rejection_reason = COALESCE($4, target_rejection_reason),
              updated_at = now()
        WHERE id = $1
          AND status = $2
        RETURNING ${REQUEST_COLUMNS}`,
      [id, fromStatus, toStatus, extras.targetRejectionReason ?? null],
    );
    if (!rows.length) return null;
    return rowToRequest(rows[0] as Record<string, unknown>);
  }

  async findTenantDisplayName(
    tenantId: string,
    runner: Querier = postgresService,
  ): Promise<string | null> {
    const { rows } = await runner.query(
      `SELECT name FROM public.tenants WHERE id = $1::uuid LIMIT 1`,
      [tenantId],
    );
    if (!rows.length) return null;
    return (rows[0] as Record<string, unknown>).name != null
      ? String((rows[0] as Record<string, unknown>).name)
      : null;
  }

  async findPatientDisplayName(
    patientUserId: string,
    runner: Querier = postgresService,
  ): Promise<string | null> {
    const { rows } = await runner.query(
      `SELECT full_name FROM auth.users WHERE id = $1::uuid LIMIT 1`,
      [patientUserId],
    );
    if (!rows.length) return null;
    const name = (rows[0] as Record<string, unknown>).full_name;
    return name != null ? String(name).trim() || null : null;
  }
}

export const pharmacyShortageTransferRequestRepository =
  new PharmacyShortageTransferRequestRepository();
