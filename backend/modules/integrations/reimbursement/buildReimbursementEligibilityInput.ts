import type { ReimbursementEligibilityInput } from "./types/reimbursementEligibility.ts";

export type OrderLineForReimbursement = {
  prescriptionItemId: string;
  quantity: number;
  unitPrice: number;
  reimbursementRate?: number | null;
  nationalCode?: string | null;
};

/** Default jurisdiction until per-tenant country is modeled on pharmacy. */
export function defaultReimbursementJurisdiction(): "LU" | "FR" {
  const j = (Deno.env.get("MEDILOOP_DEFAULT_REIMBURSEMENT_JURISDICTION") ?? "LU")
    .trim()
    .toUpperCase();
  return j === "FR" ? "FR" : "LU";
}

export function buildReimbursementEligibilityInput(params: {
  patientId: string;
  pharmacyTenantId: string;
  prescriptionId: string;
  orderId: string;
  prescriberId?: string;
  jurisdiction?: "LU" | "FR";
  lines: OrderLineForReimbursement[];
}): ReimbursementEligibilityInput {
  return {
    jurisdiction: params.jurisdiction ?? defaultReimbursementJurisdiction(),
    patientId: params.patientId,
    pharmacyTenantId: params.pharmacyTenantId,
    prescriptionId: params.prescriptionId,
    orderId: params.orderId,
    prescriberId: params.prescriberId,
    lines: params.lines.map((line) => ({
      medicationId: line.prescriptionItemId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      reimbursementRate: line.reimbursementRate ?? undefined,
      nationalCode: line.nationalCode ?? undefined,
    })),
  };
}
