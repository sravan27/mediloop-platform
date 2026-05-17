import type { ProductRegulationType } from "@/services/supplierProductsApi";

export const REGULATION_TYPE_OPTIONS: Array<{
  value: ProductRegulationType;
  label: string;
  hint: string;
}> = [
  {
    value: "otc",
    label: "OTC",
    hint: "Over-the-counter — B2B catalogue only in Track A.",
  },
  {
    value: "parapharmacy",
    label: "Parapharmacy",
    hint: "Para-pharmacy — not public marketplace in this release.",
  },
  {
    value: "prescription_required",
    label: "Prescription required",
    hint: "B2B reference for pharmacies — never public checkout or patient purchase.",
  },
  {
    value: "secured_prescription_required",
    label: "Secured prescription",
    hint: "Controlled Rx — B2B reference only; stricter handling.",
  },
  {
    value: "pharmacy_only",
    label: "Pharmacy only",
    hint: "Dispensed by pharmacy — B2B listing only.",
  },
  {
    value: "medical_device",
    label: "Medical device",
    hint: "Device SKU — B2B catalogue.",
  },
  {
    value: "wellness",
    label: "Wellness",
    hint: "Wellness product — B2B catalogue.",
  },
  {
    value: "supplement",
    label: "Supplement",
    hint: "Supplement — B2B catalogue.",
  },
  {
    value: "cosmetic",
    label: "Cosmetic",
    hint: "Cosmetic — B2B catalogue.",
  },
  {
    value: "other",
    label: "Other",
    hint: "Other regulated goods — B2B catalogue.",
  },
];

export function regulationTypeLabel(type: ProductRegulationType): string {
  return REGULATION_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

export function isRxRegulationType(type: ProductRegulationType): boolean {
  return type === "prescription_required" ||
    type === "secured_prescription_required";
}
