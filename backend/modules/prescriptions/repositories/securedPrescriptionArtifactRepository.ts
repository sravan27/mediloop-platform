import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  Jurisdiction,
  SecuredArtifactType,
} from "../types/statuses.ts";
import type { SecuredPrescriptionArtifact } from "../types/securedPrescription.ts";

type Querier = Pick<QueryRunner, "query">;

export interface InsertSecuredArtifactInput {
  prescriptionId: string;
  artifactType: SecuredArtifactType;
  payloadHash: string;
  signatureAlgorithm: string | null;
  signedByUserId: string;
  signedByMembershipId: string;
  professionalTenantId: string;
  jurisdiction: Jurisdiction;
  expiresAt: string | null;
  metadata: Record<string, unknown>;
}

export class SecuredPrescriptionArtifactRepository {
  async insert(
    input: InsertSecuredArtifactInput,
    runner: Querier = postgresService,
  ): Promise<SecuredPrescriptionArtifact> {
    const { rows } = await runner.query(
      `INSERT INTO secured_prescription_artifacts (
         prescription_id, artifact_type, payload_hash, signature_algorithm,
         signed_by_user_id, signed_by_membership_id, professional_tenant_id,
         jurisdiction, expires_at, metadata
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
       RETURNING *`,
      [
        input.prescriptionId,
        input.artifactType,
        input.payloadHash,
        input.signatureAlgorithm,
        input.signedByUserId,
        input.signedByMembershipId,
        input.professionalTenantId,
        input.jurisdiction,
        input.expiresAt,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
    return rowToArtifact(rows[0] as Record<string, unknown>);
  }

  async listByPrescriptionId(
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<SecuredPrescriptionArtifact[]> {
    const { rows } = await runner.query(
      `SELECT * FROM secured_prescription_artifacts
       WHERE prescription_id = $1
       ORDER BY created_at ASC`,
      [prescriptionId],
    );
    return (rows as Record<string, unknown>[]).map(rowToArtifact);
  }

  async findById(
    id: string,
    runner: Querier = postgresService,
  ): Promise<SecuredPrescriptionArtifact | null> {
    const { rows } = await runner.query(
      `SELECT * FROM secured_prescription_artifacts WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) return null;
    return rowToArtifact(rows[0] as Record<string, unknown>);
  }

  async supersedeActiveArtifacts(
    prescriptionId: string,
    supersededByArtifactId: string,
    runner: Querier = postgresService,
  ): Promise<string[]> {
    const { rows } = await runner.query(
      `UPDATE secured_prescription_artifacts
       SET revoked_at = COALESCE(revoked_at, now()),
           metadata = metadata || jsonb_build_object(
             'supersededByArtifactId', $2::text
           )
       WHERE prescription_id = $1
         AND id != $2::uuid
         AND revoked_at IS NULL
       RETURNING id::text`,
      [prescriptionId, supersededByArtifactId],
    );
    return (rows as { id: string }[]).map((r) => String(r.id));
  }

  async revokeArtifact(
    artifactId: string,
    runner: Querier = postgresService,
  ): Promise<SecuredPrescriptionArtifact | null> {
    const { rows } = await runner.query(
      `UPDATE secured_prescription_artifacts
       SET revoked_at = COALESCE(revoked_at, now())
       WHERE id = $1
       RETURNING *`,
      [artifactId],
    );
    if (!rows.length) return null;
    return rowToArtifact(rows[0] as Record<string, unknown>);
  }

  async revokeAllForPrescription(
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<string[]> {
    const { rows } = await runner.query(
      `UPDATE secured_prescription_artifacts
       SET revoked_at = COALESCE(revoked_at, now())
       WHERE prescription_id = $1
         AND revoked_at IS NULL
       RETURNING id::text`,
      [prescriptionId],
    );
    return (rows as { id: string }[]).map((r) => String(r.id));
  }

  async findLatestCanonicalHash(
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<string | null> {
    const { rows } = await runner.query(
      `SELECT payload_hash
       FROM secured_prescription_artifacts
       WHERE prescription_id = $1
         AND artifact_type = 'canonical_payload'
         AND revoked_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1`,
      [prescriptionId],
    );
    if (!rows.length) return null;
    return String((rows[0] as { payload_hash: string }).payload_hash);
  }
}

function rowToArtifact(row: Record<string, unknown>): SecuredPrescriptionArtifact {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    artifactType: row.artifact_type as SecuredPrescriptionArtifact["artifactType"],
    payloadHash: String(row.payload_hash),
    signatureAlgorithm: row.signature_algorithm == null
      ? null
      : String(row.signature_algorithm),
    signedByUserId: String(row.signed_by_user_id),
    signedByMembershipId: String(row.signed_by_membership_id),
    professionalTenantId: String(row.professional_tenant_id),
    jurisdiction: row.jurisdiction as SecuredPrescriptionArtifact["jurisdiction"],
    expiresAt: row.expires_at == null ? null : new Date(String(row.expires_at)).toISOString(),
    createdAt: new Date(String(row.created_at)).toISOString(),
    revokedAt: row.revoked_at == null ? null : new Date(String(row.revoked_at)).toISOString(),
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
  };
}

export const securedPrescriptionArtifactRepository =
  new SecuredPrescriptionArtifactRepository();
