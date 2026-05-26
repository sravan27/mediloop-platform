import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";
import type { StructuredDosageFormValues } from "@/lib/prescriptions/structuredDosage";
import { EMPTY_STRUCTURED_DOSAGE } from "@/lib/prescriptions/structuredDosage";
import { DOSAGE_ROUTES, DOSE_UNITS } from "@/lib/prescriptions/structuredDosage";
import { resolveCatalogPrescribingHint } from "@/lib/prescriptions/catalogPrescribingHints";

export interface PrescriptionItemDraftFromCatalog {
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  activeSubstance: string | null;
  dosageForm: string | null;
  strength: string | null;
  prescribedQuantity: string;
  unit: string;
  structured: StructuredDosageFormValues;
  isControlledOrSecured: boolean;
  /** Suggested free-text / structured posology from catalog metadata. */
  prescribingHint: string | null;
}

export interface CatalogFieldVariants {
  strengths: string[];
  units: Array<{ value: string; label: string; quantity: string }>;
  routes: string[];
}

function uniqueNonEmpty(values: (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw?.trim();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out;
}

/** Group catalog rows that likely represent the same product family. */
export function catalogProductGroupKey(item: PharmacyMedicationCatalogItem): string {
  const brand = (item.brandName ?? item.genericName ?? "").trim().toLowerCase();
  const substance = (item.activeSubstance ?? "").trim().toLowerCase();
  return `${substance}::${brand}`;
}

export function buildCatalogFieldVariants(
  selected: PharmacyMedicationCatalogItem,
  searchResults: PharmacyMedicationCatalogItem[],
): CatalogFieldVariants {
  const groupKey = catalogProductGroupKey(selected);
  const siblings = searchResults.filter(
    (row) => catalogProductGroupKey(row) === groupKey,
  );
  const pool = siblings.length > 0 ? siblings : [selected];

  const strengths = uniqueNonEmpty(pool.map((r) => r.strength));
  const routes = uniqueNonEmpty(
    pool.map((r) => r.routeOfAdministration).map(normalizeRouteOption),
  );

  const unitMap = new Map<string, { value: string; label: string; quantity: string }>();
  for (const row of pool) {
    const unit = normalizePrescriptionUnit(row.packageUnitType);
    const qty = row.packageUnitCount != null && row.packageUnitCount > 0
      ? String(row.packageUnitCount)
      : "1";
    const key = `${unit}:${qty}`;
    if (!unitMap.has(key)) {
      unitMap.set(key, {
        value: unit,
        label: formatUnitLabel(unit, row.packageUnitCount),
        quantity: qty,
      });
    }
  }

  return {
    strengths,
    units: [...unitMap.values()],
    routes,
  };
}

export function normalizePrescriptionUnit(
  packageUnitType: string | null | undefined,
): string {
  const raw = (packageUnitType ?? "").trim().toLowerCase();
  if (!raw) return "tablet";
  if (raw.includes("ml")) return "ml";
  if (raw.includes("capsule") || raw.includes("gélule") || raw.includes("gelule")) {
    return "capsule";
  }
  if (raw.includes("patch") || raw.includes("dispositif")) return "patch";
  if (raw.includes("sachet")) return "sachet";
  if (raw.includes("ampoule") || raw.includes("flacon")) return "ampoule";
  if (raw.includes("comprimé") || raw.includes("comprime") || raw.includes("tablet")) {
    return "tablet";
  }
  if (raw.includes("boîte") || raw.includes("boite") || raw.includes("box")) return "box";
  return "tablet";
}

function formatUnitLabel(unit: string, packageUnitCount: number | null): string {
  const base = unit.charAt(0).toUpperCase() + unit.slice(1).replace(/_/g, " ");
  if (packageUnitCount != null && packageUnitCount > 0) {
    return `${base} (pack ${packageUnitCount})`;
  }
  return base;
}

function normalizeRouteOption(route: string | null | undefined): string {
  const raw = (route ?? "").trim().toLowerCase();
  if (!raw) return "";
  const direct = DOSAGE_ROUTES.find((r) => r === raw);
  if (direct) return direct;
  if (raw.includes("oral") || raw.includes("bucc") || raw.includes("subling")) {
    return "oral";
  }
  if (raw.includes("cutan") || raw.includes("topique") || raw.includes("topical")) {
    return "topical";
  }
  if (raw.includes("nasal")) return "nasal";
  if (raw.includes("inject") || raw.includes("iv") || raw.includes("im")) {
    return "intravenous";
  }
  if (raw.includes("rectal")) return "rectal";
  if (raw.includes("vaginal")) return "vaginal";
  return raw.replace(/\s+/g, "_");
}

function mapDoseUnit(packageUnitType: string | null | undefined): string {
  const unit = normalizePrescriptionUnit(packageUnitType);
  const match = DOSE_UNITS.find((u) => u === unit);
  return match ?? "tablet";
}

export function mapCatalogItemToPrescriptionDraft(
  item: PharmacyMedicationCatalogItem,
): PrescriptionItemDraftFromCatalog {
  const quantity =
    item.packageUnitCount != null && item.packageUnitCount > 0
      ? String(item.packageUnitCount)
      : "1";
  const unit = normalizePrescriptionUnit(item.packageUnitType);
  const route = normalizeRouteOption(item.routeOfAdministration);

  const prescribingHint = resolveCatalogPrescribingHint(item);

  const structured: StructuredDosageFormValues = {
    ...EMPTY_STRUCTURED_DOSAGE,
    doseQuantity: "1",
    doseUnit: mapDoseUnit(item.packageUnitType),
    route: route && DOSAGE_ROUTES.includes(route as typeof DOSAGE_ROUTES[number])
      ? route
      : route || "",
    // Prescriber free-text — not prefilled from catalog (see prescribingHint / instructions).
    freeTextInstructions: "",
  };

  return {
    medicationCode: item.code,
    medicationCodeSystem: item.codeSystem,
    medicationName: item.normalizedDisplayName || item.brandName || item.code,
    activeSubstance: item.activeSubstance,
    dosageForm: item.dosageForm,
    strength: item.strength,
    prescribedQuantity: quantity,
    unit,
    structured,
    isControlledOrSecured: item.securedPrescriptionRequired ||
      item.controlledSubstanceFlag,
    prescribingHint,
  };
}
