/**
 * Keys that must never appear in supplier portal API payloads (PHI / payment).
 * Mirrors backend SUPPLIER_ORDER_FORBIDDEN_RESPONSE_KEYS.
 */

export const SUPPLIER_FORBIDDEN_RESPONSE_KEYS = [
  "patientId",
  "patient_id",
  "prescriptionId",
  "prescription_id",
  "diagnosis",
  "adherence",
  "prescriptionQr",
  "prescription_qr",
  "deliveryQr",
  "delivery_qr",
  "paymentSession",
  "payment_session",
  "notes",
  "pharmacyTenantId",
  "pharmacy_tenant_id",
  "createdByUserId",
  "created_by_user_id",
] as const;

export function collectObjectKeys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) {
    return value.flatMap((v, i) => collectObjectKeys(v, `${prefix}[${i}]`));
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    return [path, ...collectObjectKeys(v, path)];
  });
}

export function assertNoForbiddenSupplierKeys(value: unknown): void {
  const keys = collectObjectKeys(value);
  for (const forbidden of SUPPLIER_FORBIDDEN_RESPONSE_KEYS) {
    const hit = keys.find((k) =>
      k === forbidden || k.endsWith(`.${forbidden}`) ||
      k.split(".").pop() === forbidden
    );
    if (hit) {
      throw new Error(`Forbidden key in supplier response: ${hit}`);
    }
  }
}
