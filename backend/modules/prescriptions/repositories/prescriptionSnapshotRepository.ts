import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  CreatePrescriptionSignedSnapshotInput,
  PrescriptionSignedSnapshot,
  SignedSnapshotPayload,
} from "../types/index.ts";

type Querier = Pick<QueryRunner, "query">;

/**
 * Data-access layer for `prescription_signed_snapshots` (migration_076).
 *
 * Stays infrastructural: no hashing, no payload validation, no audit
 * trail. The service builds the payload + hash, opens the transaction,
 * and asks this repository to write the row.
 *
 * The signed snapshot is **append-only** — the table has no UPDATE /
 * DELETE methods on this repository. If we ever need to revoke a
 * signature, we'll add a separate `signature_revocations` table rather
 * than mutating the snapshot.
 */
export class PrescriptionSnapshotRepository {
  /**
   * Insert a signed snapshot. The `UNIQUE (prescription_id)` constraint
   * doubles as a "one signature per prescription" guard — a second call
   * on the same prescription raises a `unique_violation` (Postgres
   * SQLSTATE 23505), which the service maps to a 409.
   */
  async create(
    input: CreatePrescriptionSignedSnapshotInput,
    runner: Querier = postgresService,
  ): Promise<PrescriptionSignedSnapshot> {
    const { rows } = await runner.query(
      `INSERT INTO prescription_signed_snapshots (
         prescription_id,
         signed_at,
         signed_by_user_id,
         signed_by_tenant_id,
         signed_by_membership_id,
         snapshot_jsonb,
         snapshot_hash
       )
       VALUES ($1, $2::timestamptz, $3, $4, $5, $6::jsonb, $7)
       RETURNING ${SNAPSHOT_COLUMNS}`,
      [
        input.prescriptionId,
        input.signedAt,
        input.signedByUserId,
        input.signedByTenantId,
        input.signedByMembershipId,
        JSON.stringify(input.snapshot),
        input.snapshotHash,
      ],
    );
    return rowToSnapshot(rows[0] as Record<string, unknown>);
  }

  async findByPrescriptionId(
    prescriptionId: string,
  ): Promise<PrescriptionSignedSnapshot | null> {
    const { rows } = await postgresService.query(
      `SELECT ${SNAPSHOT_COLUMNS}
         FROM prescription_signed_snapshots
        WHERE prescription_id = $1
        LIMIT 1`,
      [prescriptionId],
    );
    if (rows.length === 0) return null;
    return rowToSnapshot(rows[0] as Record<string, unknown>);
  }

  async findByVerificationReference(
    verificationReference: string,
  ): Promise<PrescriptionSignedSnapshot | null> {
    const { rows } = await postgresService.query(
      `SELECT ${SNAPSHOT_COLUMNS}
         FROM prescription_signed_snapshots
        WHERE snapshot_jsonb->'documentVerification'->>'verificationReference' = $1
        LIMIT 1`,
      [verificationReference],
    );
    if (rows.length === 0) return null;
    return rowToSnapshot(rows[0] as Record<string, unknown>);
  }
}

const SNAPSHOT_COLUMNS = `
  id::text                              AS id,
  prescription_id::text                 AS prescription_id,
  signed_at,
  signed_by_user_id::text               AS signed_by_user_id,
  signed_by_tenant_id::text             AS signed_by_tenant_id,
  signed_by_membership_id::text         AS signed_by_membership_id,
  snapshot_jsonb,
  snapshot_hash,
  created_at
`;

function rowToSnapshot(row: Record<string, unknown>): PrescriptionSignedSnapshot {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    signedAt: toIso(row.signed_at) ?? "",
    signedByUserId: String(row.signed_by_user_id),
    signedByTenantId: String(row.signed_by_tenant_id),
    signedByMembershipId:
      row.signed_by_membership_id == null
        ? null
        : String(row.signed_by_membership_id),
    snapshot: parseSnapshot(row.snapshot_jsonb),
    snapshotHash: String(row.snapshot_hash),
    createdAt: toIso(row.created_at) ?? "",
  };
}

function parseSnapshot(value: unknown): SignedSnapshotPayload {
  if (value == null) {
    throw new Error("snapshot_jsonb is null but column is NOT NULL");
  }
  // deno-postgres returns JSONB as an already-parsed value, but to be
  // resilient against driver quirks (and stringified JSON in tests) we
  // accept both. If it's neither, surface the underlying parse error
  // rather than producing a malformed snapshot object.
  if (typeof value === "string") {
    return JSON.parse(value) as SignedSnapshotPayload;
  }
  return value as SignedSnapshotPayload;
}

function toIso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export const prescriptionSnapshotRepository =
  new PrescriptionSnapshotRepository();
