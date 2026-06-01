/**
 * Resolve human-readable patient / prescriber labels for prescription reads.
 * Never exposes raw UUIDs on operational UAT surfaces when a name exists.
 */

import { postgresService } from "../../../shared/services/postgresService.ts";
import type { Prescription } from "../types/prescription.ts";

export type UserProfileHint = {
  fullName: string | null;
  professionalTitle: string | null;
};

export type PrescriptionWithPartyDisplay = Prescription & {
  patientDisplayName: string | null;
  prescriberDisplayName: string | null;
  prescriberProfessionalTitle: string | null;
};

function postgresErrorFields(
  err: unknown,
): { code: string; message: string } | null {
  if (!err || typeof err !== "object") return null;
  const fields = (err as { fields?: { code?: unknown; message?: unknown } })
    .fields;
  const code = typeof fields?.code === "string" ? fields.code : "";
  const message = typeof fields?.message === "string" ? fields.message : "";
  if (!code && !message) return null;
  return { code, message };
}

/** True when migration_127 has not been applied yet. */
export function isMissingAuthUsersProfessionalTitleColumn(
  err: unknown,
): boolean {
  const pg = postgresErrorFields(err);
  if (!pg) return false;
  return (
    pg.code === "42703" &&
    pg.message.toLowerCase().includes("professional_title")
  );
}

async function lookupUserProfileHintsNamesOnly(
  userIds: string[],
): Promise<Map<string, UserProfileHint>> {
  const result = await postgresService.query(
    `SELECT id::text AS id,
            NULLIF(TRIM(full_name), '') AS full_name
       FROM auth.users
      WHERE id = ANY($1::uuid[])`,
    [userIds],
  );

  const map = new Map<string, UserProfileHint>();
  for (const row of result.rows) {
    const id = String(row.id);
    map.set(id, {
      fullName: (row.full_name as string | null)?.trim() || null,
      professionalTitle: null,
    });
  }
  return map;
}

export async function lookupUserProfileHints(
  userIds: string[],
): Promise<Map<string, UserProfileHint>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return new Map();

  try {
    const result = await postgresService.query(
      `SELECT id::text AS id,
              NULLIF(TRIM(full_name), '') AS full_name,
              NULLIF(TRIM(professional_title), '') AS professional_title
         FROM auth.users
        WHERE id = ANY($1::uuid[])`,
      [unique],
    );

    const map = new Map<string, UserProfileHint>();
    for (const row of result.rows) {
      const id = String(row.id);
      map.set(id, {
        fullName: (row.full_name as string | null)?.trim() || null,
        professionalTitle: (row.professional_title as string | null)?.trim() ||
          null,
      });
    }
    return map;
  } catch (err) {
    if (!isMissingAuthUsersProfessionalTitleColumn(err)) throw err;

    console.warn(
      "[prescriptionPartyDisplay] auth.users.professional_title missing — apply migration_127 (scripts/apply-auth-users-professional-title-migration.ts). Using names-only fallback.",
    );
    return await lookupUserProfileHintsNamesOnly(unique);
  }
}

/** @deprecated Use lookupUserProfileHints — kept for callers needing names only. */
export async function lookupUserDisplayNames(
  userIds: string[],
): Promise<Map<string, string>> {
  const hints = await lookupUserProfileHints(userIds);
  const map = new Map<string, string>();
  for (const [id, hint] of hints) {
    if (hint.fullName) map.set(id, hint.fullName);
  }
  return map;
}

export async function enrichPrescriptionsWithPartyDisplay(
  items: Prescription[],
): Promise<PrescriptionWithPartyDisplay[]> {
  if (items.length === 0) return [];

  const hints = await lookupUserProfileHints(
    items.flatMap((rx) => [rx.patientId, rx.prescriberUserId]),
  );

  return items.map((rx) => {
    const patient = hints.get(rx.patientId);
    const prescriber = hints.get(rx.prescriberUserId);
    return {
      ...rx,
      patientDisplayName: patient?.fullName ?? null,
      prescriberDisplayName: prescriber?.fullName ?? null,
      prescriberProfessionalTitle: prescriber?.professionalTitle ?? null,
    };
  });
}

export async function enrichPrescriptionWithPartyDisplay(
  rx: Prescription,
): Promise<PrescriptionWithPartyDisplay> {
  const [enriched] = await enrichPrescriptionsWithPartyDisplay([rx]);
  return enriched;
}
