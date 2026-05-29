import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  PharmacyShortageTransferCandidate,
  PharmacyShortageTransferCandidateStatus,
  PharmacyShortageTransferMatchType,
} from "../types/pharmacyShortageTransferCandidate.ts";

type Querier = Pick<QueryRunner, "query">;

const COLUMNS = `
  id,
  shortage_notification_id,
  patient_user_id,
  candidate_pharmacy_tenant_id,
  match_type,
  status,
  distance_km,
  created_at,
  selected_at
`;

function rowToRecord(
  row: Record<string, unknown>,
): PharmacyShortageTransferCandidate {
  return {
    id: String(row.id),
    shortageNotificationId: String(row.shortage_notification_id),
    patientUserId: String(row.patient_user_id),
    candidatePharmacyTenantId: String(row.candidate_pharmacy_tenant_id),
    matchType: String(row.match_type) as PharmacyShortageTransferMatchType,
    status: String(row.status) as PharmacyShortageTransferCandidateStatus,
    distanceKm: row.distance_km != null ? Number(row.distance_km) : null,
    createdAt: String(row.created_at),
    selectedAt: row.selected_at != null ? String(row.selected_at) : null,
  };
}

export class PharmacyShortageTransferCandidateRepository {
  async insertSuggested(
    input: {
      shortageNotificationId: string;
      patientUserId: string;
      candidatePharmacyTenantId: string;
      matchType: PharmacyShortageTransferMatchType;
      distanceKm: number | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferCandidate> {
    const { rows } = await runner.query(
      `INSERT INTO pharmacy_shortage_transfer_candidates (
         shortage_notification_id,
         patient_user_id,
         candidate_pharmacy_tenant_id,
         match_type,
         status,
         distance_km
       ) VALUES ($1, $2, $3, $4, 'suggested', $5)
       RETURNING ${COLUMNS}`,
      [
        input.shortageNotificationId,
        input.patientUserId,
        input.candidatePharmacyTenantId,
        input.matchType,
        input.distanceKm,
      ],
    );
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async findSelectedByNotification(
    shortageNotificationId: string,
    patientUserId: string,
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferCandidate | null> {
    const { rows } = await runner.query(
      `SELECT ${COLUMNS}
         FROM pharmacy_shortage_transfer_candidates
        WHERE shortage_notification_id = $1
          AND patient_user_id = $2
          AND status = 'selected_by_patient'
        LIMIT 1`,
      [shortageNotificationId, patientUserId],
    );
    if (!rows.length) return null;
    return rowToRecord(rows[0] as Record<string, unknown>);
  }

  async selectCandidate(
    input: {
      shortageNotificationId: string;
      patientUserId: string;
      candidatePharmacyTenantId: string;
      matchType: PharmacyShortageTransferMatchType;
      distanceKm: number | null;
    },
    runner: Querier = postgresService,
  ): Promise<PharmacyShortageTransferCandidate> {
    await runner.query(
      `UPDATE pharmacy_shortage_transfer_candidates
          SET status = 'expired'
        WHERE shortage_notification_id = $1
          AND patient_user_id = $2
          AND status = 'selected_by_patient'`,
      [input.shortageNotificationId, input.patientUserId],
    );

    const { rows } = await runner.query(
      `INSERT INTO pharmacy_shortage_transfer_candidates (
         shortage_notification_id,
         patient_user_id,
         candidate_pharmacy_tenant_id,
         match_type,
         status,
         distance_km,
         selected_at
       ) VALUES ($1, $2, $3, $4, 'selected_by_patient', $5, now())
       RETURNING ${COLUMNS}`,
      [
        input.shortageNotificationId,
        input.patientUserId,
        input.candidatePharmacyTenantId,
        input.matchType,
        input.distanceKm,
      ],
    );
    return rowToRecord(rows[0] as Record<string, unknown>);
  }
}

export const pharmacyShortageTransferCandidateRepository =
  new PharmacyShortageTransferCandidateRepository();
