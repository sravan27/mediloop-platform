import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type { PublicVerificationResult } from "../types/securedPrescription.ts";

type Querier = Pick<QueryRunner, "query">;

export type VerificationChannel =
  | "public"
  | "authenticated_pharmacy"
  | "authenticated_prescriber"
  | "authenticated_patient";

export interface LogVerificationAttemptInput {
  prescriptionId: string | null;
  artifactId: string | null;
  tokenHashPrefix: string | null;
  verificationResult: PublicVerificationResult;
  verificationChannel: VerificationChannel;
  actorUserId: string | null;
  actorTenantId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export class PrescriptionVerificationAttemptRepository {
  async log(
    input: LogVerificationAttemptInput,
    runner: Querier = postgresService,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO prescription_verification_attempts (
         prescription_id,
         artifact_id,
         token_hash_prefix,
         verification_result,
         verification_channel,
         actor_user_id,
         actor_tenant_id,
         ip_address,
         user_agent
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::inet, $9)`,
      [
        input.prescriptionId,
        input.artifactId,
        input.tokenHashPrefix,
        input.verificationResult,
        input.verificationChannel,
        input.actorUserId,
        input.actorTenantId,
        input.ipAddress,
        input.userAgent,
      ],
    );
  }

  async listByPrescriptionId(
    prescriptionId: string,
    runner: Querier = postgresService,
  ): Promise<
    {
      verificationResult: PublicVerificationResult;
      verificationChannel: VerificationChannel;
      createdAt: string;
    }[]
  > {
    const { rows } = await runner.query(
      `SELECT verification_result, verification_channel, created_at
       FROM prescription_verification_attempts
       WHERE prescription_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [prescriptionId],
    );
    return (rows as Record<string, unknown>[]).map((row) => ({
      verificationResult: String(
        row.verification_result,
      ) as PublicVerificationResult,
      verificationChannel: String(
        row.verification_channel,
      ) as VerificationChannel,
      createdAt: new Date(String(row.created_at)).toISOString(),
    }));
  }
}

export const prescriptionVerificationAttemptRepository =
  new PrescriptionVerificationAttemptRepository();
