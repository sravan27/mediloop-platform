import { postgresService } from "../../../shared/services/postgresService.ts";

export async function allowsThirdPartyOcr(patientId: string): Promise<boolean> {
  try {
    const result = await postgresService.query(
      `SELECT allow_third_party_ocr
         FROM auth.users
        WHERE id = $1::uuid
        LIMIT 1`,
      [patientId],
    );
    const row = result.rows[0] as { allow_third_party_ocr?: unknown } | undefined;
    if (!row) return true;
    return row.allow_third_party_ocr !== false;
  } catch (err) {
    // Backward compatibility when migration_128 is not yet applied.
    const pg = (err as { fields?: { code?: unknown; message?: unknown } })?.fields;
    const code = typeof pg?.code === "string" ? pg.code : "";
    const message = typeof pg?.message === "string" ? pg.message : "";
    if (code === "42703" && message.toLowerCase().includes("allow_third_party_ocr")) {
      console.warn(
        "[prescriptionOcrPatientPreference] allow_third_party_ocr missing — defaulting to enabled (apply migration_128).",
      );
      return true;
    }
    throw err;
  }
}
