import { postgresService } from "../../../shared/services/postgresService.ts";
import type { PrescriberSigningAssets } from "./prescriptionDocumentVerification.ts";

export async function loadPrescriberSigningAssets(
  userId: string,
): Promise<PrescriberSigningAssets> {
  const { rows } = await postgresService.query(
    `SELECT
       license_number,
       doctor_logo_r2_key,
       doctor_signature_r2_key,
       updated_at
     FROM auth.users
     WHERE id = $1::uuid
     LIMIT 1`,
    [userId],
  );
  if (rows.length === 0) {
    return {
      licenseNumber: null,
      doctorLogoR2Key: null,
      doctorSignatureR2Key: null,
      profileUpdatedAt: null,
    };
  }
  const row = rows[0] as Record<string, unknown>;
  return {
    licenseNumber: row.license_number == null
      ? null
      : String(row.license_number),
    doctorLogoR2Key: row.doctor_logo_r2_key == null
      ? null
      : String(row.doctor_logo_r2_key),
    doctorSignatureR2Key: row.doctor_signature_r2_key == null
      ? null
      : String(row.doctor_signature_r2_key),
    profileUpdatedAt: row.updated_at instanceof Date
      ? row.updated_at.toISOString()
      : row.updated_at == null
      ? null
      : String(row.updated_at),
  };
}
