import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";

type Querier = Pick<QueryRunner, "query">;

export interface VerificationTokenRow {
  id: string;
  prescriptionId: string;
  artifactId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface InsertVerificationTokenInput {
  prescriptionId: string;
  artifactId: string;
  tokenHash: string;
  expiresAt: string;
}

export class PrescriptionVerificationTokenRepository {
  async insert(
    input: InsertVerificationTokenInput,
    runner: Querier = postgresService,
  ): Promise<VerificationTokenRow> {
    const { rows } = await runner.query(
      `INSERT INTO prescription_verification_tokens (
         prescription_id, artifact_id, token_hash, expires_at
       ) VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [input.prescriptionId, input.artifactId, input.tokenHash, input.expiresAt],
    );
    return rowToToken(rows[0] as Record<string, unknown>);
  }

  async revokeByArtifactIds(
    artifactIds: string[],
    runner: Querier = postgresService,
  ): Promise<void> {
    if (!artifactIds.length) return;
    await runner.query(
      `UPDATE prescription_verification_tokens
       SET revoked_at = COALESCE(revoked_at, now())
       WHERE artifact_id = ANY($1::uuid[])`,
      [artifactIds],
    );
  }

  async revokeByPrescriptionId(
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `UPDATE prescription_verification_tokens
       SET revoked_at = COALESCE(revoked_at, now())
       WHERE prescription_id = $1 AND revoked_at IS NULL`,
      [prescriptionId],
    );
  }

  async findByTokenHash(
    tokenHash: string,
    runner: Querier = postgresService,
  ): Promise<VerificationTokenRow | null> {
    const { rows } = await runner.query(
      `SELECT * FROM prescription_verification_tokens
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash],
    );
    if (!rows.length) return null;
    return rowToToken(rows[0] as Record<string, unknown>);
  }
}

function rowToToken(row: Record<string, unknown>): VerificationTokenRow {
  return {
    id: String(row.id),
    prescriptionId: String(row.prescription_id),
    artifactId: String(row.artifact_id),
    tokenHash: String(row.token_hash),
    expiresAt: new Date(String(row.expires_at)).toISOString(),
    revokedAt: row.revoked_at == null
      ? null
      : new Date(String(row.revoked_at)).toISOString(),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

export const prescriptionVerificationTokenRepository =
  new PrescriptionVerificationTokenRepository();
