/**
 * Pure helpers for building + hashing the immutable
 * `SignedSnapshotPayload` written by `PrescriptionService.sign` into
 * `prescription_signed_snapshots`.
 *
 * Lives in its own module so it can be unit-tested without dragging in
 * the repository / outbox / audit dependencies of the service. Also lets
 * future PRs (digital-signature integration, FHIR exporter) reuse the
 * same canonicalisation rule.
 *
 * ## Canonicalisation rule
 *
 * The hash MUST be deterministic across runs, so we serialise the
 * payload with `stableStringify`: object keys sorted alphabetically,
 * arrays preserved in their input order. Item-array ordering is the
 * service's responsibility — `buildSignedSnapshot` sorts items by `id`
 * ascending before serialising, so re-running the build with the same
 * prescription + items always produces the same hash.
 *
 * Hash format: SHA-256 over the UTF-8 bytes of the canonical JSON.
 * Lowercase hex, exactly 64 chars — matches the
 * `prescription_signed_snapshots.snapshot_hash CHECK char_length=64`
 * constraint at the DB layer.
 */

import type {
  Prescription,
  PrescriptionItem,
  SignedSnapshotItem,
  SignedSnapshotPayload,
} from "../types/index.ts";
import type { PrescriptionDocumentVerificationMetadata } from "../types/documentVerification.ts";
import { SIGNED_SNAPSHOT_SCHEMA_VERSION } from "../types/signedSnapshot.ts";

/**
 * Build the frozen payload from the current prescription row + its
 * items. The `signedAt` parameter is the timestamp the service is about
 * to stamp on the prescription row — supplied here so the snapshot and
 * the parent row agree on the exact same instant.
 */
export function buildSignedSnapshot(
  rx: Prescription,
  items: PrescriptionItem[],
  signedAt: string,
  documentVerification?: PrescriptionDocumentVerificationMetadata,
): SignedSnapshotPayload {
  const payload: SignedSnapshotPayload = {
    schemaVersion: SIGNED_SNAPSHOT_SCHEMA_VERSION,
    prescriptionId: rx.id,
    countryCode: rx.countryCode,
    prescriberType: rx.prescriberType,
    prescriptionType: rx.prescriptionType,
    recurrenceType: rx.recurrenceType,
    patientId: rx.patientId,
    animalId: rx.animalId,
    prescriberUserId: rx.prescriberUserId,
    professionalTenantId: rx.professionalTenantId,
    signedByMembershipId: rx.createdByMembershipId,
    clinicalContext: rx.clinicalContext,
    signedAt,
    items: items
      .slice()
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(toSnapshotItem),
  };
  if (documentVerification) {
    payload.documentVerification = documentVerification;
  }
  return payload;
}

function toSnapshotItem(item: PrescriptionItem): SignedSnapshotItem {
  return {
    activeSubstance: item.activeSubstance,
    boxSize: item.boxSize,
    doseAmount: item.doseAmount,
    doseUnit: item.doseUnit,
    dosageForm: item.dosageForm,
    durationDays: item.durationDays,
    frequencyPerDay: item.frequencyPerDay,
    genericGroupCode: item.genericGroupCode,
    id: item.id,
    instructions: item.instructions,
    isControlledOrSecured: item.isControlledOrSecured,
    medicationCode: item.medicationCode,
    medicationCodeSystem: item.medicationCodeSystem,
    medicationName: item.medicationName,
    prescribedQuantity: item.prescribedQuantity,
    route: item.route,
    strength: item.strength,
    structuredDosage: item.structuredDosage,
    substitutionAllowed: item.substitutionAllowed,
    unit: item.unit,
  };
}

/**
 * Compute the SHA-256 hash of the canonical JSON encoding of a snapshot
 * payload. Returns 64-char lowercase hex.
 *
 * Async because Deno's `crypto.subtle.digest` is async — we don't
 * implement our own hashing.
 */
export async function hashSnapshot(
  payload: SignedSnapshotPayload,
): Promise<string> {
  const canonical = stableStringify(payload);
  const bytes = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bufferToHex(digest);
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

/**
 * Deterministic JSON encoder: sorts object keys alphabetically at every
 * level. Arrays preserve their input order, since item ordering is a
 * meaningful caller responsibility. Primitive values use the standard
 * `JSON.stringify` semantics.
 *
 * This is not a general-purpose canonical-JSON (RFC 8785) — it's the
 * subset we actually need for snapshot hashing. If we ever need to
 * exchange the hash with an external auditor, swap this for a real
 * RFC 8785 encoder and bump `SIGNED_SNAPSHOT_SCHEMA_VERSION`.
 */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(stableStringify).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const parts: string[] = [];
  for (const k of keys) {
    parts.push(JSON.stringify(k) + ":" + stableStringify(obj[k]));
  }
  return "{" + parts.join(",") + "}";
}

function bufferToHex(buf: ArrayBuffer): string {
  const view = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < view.length; i++) {
    out += view[i].toString(16).padStart(2, "0");
  }
  return out;
}
