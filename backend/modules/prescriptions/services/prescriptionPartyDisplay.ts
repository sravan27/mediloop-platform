/**
 * Resolve human-readable patient / prescriber labels for prescription reads.
 * Never exposes raw UUIDs on operational UAT surfaces when a name exists.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { Prescription } from "../types/prescription.ts";

export type PrescriptionWithPartyDisplay = Prescription & {
  patientDisplayName: string | null;
  prescriberDisplayName: string | null;
};

export async function lookupUserDisplayNames(
  userIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return new Map();

  const result = await postgresService.query(
    `SELECT id::text AS id,
            NULLIF(TRIM(full_name), '') AS full_name
       FROM auth.users
      WHERE id = ANY($1::uuid[])`,
    [unique],
  );

  const map = new Map<string, string>();
  for (const row of result.rows) {
    const id = String(row.id);
    const name = (row.full_name as string | null)?.trim();
    if (name) map.set(id, name);
  }
  return map;
}

export async function enrichPrescriptionsWithPartyDisplay(
  items: Prescription[],
): Promise<PrescriptionWithPartyDisplay[]> {
  if (items.length === 0) return [];

  const names = await lookupUserDisplayNames(
    items.flatMap((rx) => [rx.patientId, rx.prescriberUserId]),
  );

  return items.map((rx) => ({
    ...rx,
    patientDisplayName: names.get(rx.patientId) ?? null,
    prescriberDisplayName: names.get(rx.prescriberUserId) ?? null,
  }));
}

export async function enrichPrescriptionWithPartyDisplay(
  rx: Prescription,
): Promise<PrescriptionWithPartyDisplay> {
  const [enriched] = await enrichPrescriptionsWithPartyDisplay([rx]);
  return enriched;
}
