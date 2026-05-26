import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";

/**
 * Prefer server-computed hint; fall back to minimal client copy when absent.
 */
export function resolveCatalogPrescribingHint(
  item: PharmacyMedicationCatalogItem,
): string | null {
  const server = item.prescribingHint?.trim();
  if (server) return server;
  const parts: string[] = [];
  if (item.routeOfAdministration) parts.push(`Voie ${item.routeOfAdministration}`);
  if (item.dosageForm) parts.push(item.dosageForm);
  if (item.strength) parts.push(item.strength);
  const text = parts.join(" · ").trim();
  return text || null;
}
