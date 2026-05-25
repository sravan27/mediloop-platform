/**
 * Map prescription jurisdiction → medication_catalog country_code filters.
 *
 * medication_catalog is global reference data (not tenant-scoped).
 * Luxembourg prescribers still search FR BDPM rows until a native LU feed exists.
 */

export function catalogSearchCountryCodesForPrescribing(
  prescriptionCountry: string | null | undefined,
): string[] | undefined {
  const code = (prescriptionCountry ?? "").trim().toUpperCase();
  if (!code) return undefined;
  if (code === "LU") return ["LU", "FR"];
  return [code];
}
