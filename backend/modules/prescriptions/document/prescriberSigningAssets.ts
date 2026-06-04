import { postgresService } from "../../../shared/services/postgresService.ts";
import { isUndefinedTableError } from "../../../shared/utils/postgresSchemaErrors.ts";
import type { PrescriberSigningAssets } from "./prescriptionDocumentVerification.ts";

const EMPTY_PRESCRIBER_SIGNING_ASSETS: PrescriberSigningAssets = {
  licenseNumber: null,
  doctorLogoR2Key: null,
  doctorSignatureR2Key: null,
  profileUpdatedAt: null,
};

export async function loadPrescriberSigningAssets(
  userId: string,
): Promise<PrescriberSigningAssets> {
  // license_number is not on auth.users (Neon); professional ID barcodes stay null until stored elsewhere.
  try {
    const { rows } = await postgresService.query(
      `SELECT
         doctor_logo_r2_key,
         doctor_signature_r2_key,
         updated_at
       FROM auth.users
       WHERE id = $1::uuid
       LIMIT 1`,
      [userId],
    );
    if (rows.length === 0) {
      return EMPTY_PRESCRIBER_SIGNING_ASSETS;
    }
    const row = rows[0] as Record<string, unknown>;
    return {
      licenseNumber: null,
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
  } catch (err) {
    if (isUndefinedTableError(err)) {
      return EMPTY_PRESCRIBER_SIGNING_ASSETS;
    }
    throw err;
  }
}
