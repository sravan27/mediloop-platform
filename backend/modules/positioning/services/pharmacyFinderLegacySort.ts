/** Shared legacy pharmacy finder ordering (Mediloop first → distance → name). */

export interface PharmacySortableRow {
  id: string;
  name?: string;
  source?: "database" | "overpass" | string;
  distanceKm?: number | null;
}

function numericDistanceKm(p: PharmacySortableRow): number {
  const x = p.distanceKm;
  if (x == null || !Number.isFinite(x)) return Number.POSITIVE_INFINITY;
  return x;
}

export function sortPharmaciesLegacy<T extends PharmacySortableRow>(pharmacies: T[]): T[] {
  const tier = (p: PharmacySortableRow) => (p.source === "database" ? 0 : 1);
  return [...pharmacies].sort((a, b) => {
    const t = tier(a) - tier(b);
    if (t !== 0) return t;
    const da = numericDistanceKm(a);
    const db = numericDistanceKm(b);
    if (da !== db) return da - db;
    return (a.name ?? "").localeCompare(b.name ?? "", undefined, {
      sensitivity: "base",
    });
  });
}
