/**
 * Immutable signed-prescription snapshot — mirrors the
 * `prescription_signed_snapshots` table from migration_076.
 *
 * The snapshot is what the prescriber **legally signed**. It is frozen at
 * the moment of signing and never mutated. The mutable `prescriptions` row
 * may later be cancelled, expired, or partially-fulfilled by pharmacy, but
 * the snapshot stays as a point-in-time record for audit / dispute / legal
 * disclosure.
 *
 * Design rules
 *
 *  * The snapshot is denormalised: a snapshot row should be readable on
 *    its own, with no JOINs against the live `prescriptions` /
 *    `prescription_items` tables. That way, a redacted or cancelled
 *    prescription doesn't corrupt the legal record.
 *
 *  * The `version` field is the contract identifier. When we add real
 *    digital signatures (LuxTrust / eIDAS), the snapshot encoding has to
 *    stay backwards-compatible — bump the version, keep the old shape
 *    readable.
 *
 *  * `signedAt` is *also* mirrored onto the parent prescription's
 *    `signed_at` column so non-snapshot queries don't have to look up the
 *    snapshot. The two must be equal — the service writes them in the
 *    same transaction.
 */

import type { StructuredDosage } from "../dosage/structuredDosage.ts";
import type { PrescriptionDocumentVerificationMetadata } from "./documentVerification.ts";
import type {
  CountryCode,
  PrescriberType,
  PrescriptionRecurrenceType,
  PrescriptionType,
} from "./statuses.ts";

/**
 * Current snapshot schema version. Bump this whenever the serialised JSON
 * shape changes in a way that older readers would misinterpret.
 *
 *   - "1" — initial release (Phase 2 PR 2). Includes prescription header,
 *     items array (without fulfilment status — fulfilment is post-signing),
 *     and signer identity.
 *   - "2" — adds {@link PrescriptionDocumentVerificationMetadata} for QR/barcode
 *     verification references (no clinical payload in codes).
 */
export const SIGNED_SNAPSHOT_SCHEMA_VERSION = "2" as const;
export type SignedSnapshotSchemaVersion =
  typeof SIGNED_SNAPSHOT_SCHEMA_VERSION;

/**
 * Item shape inside the snapshot. Deliberately a flat copy of the columns
 * we want frozen — we do *not* include FK ids that could be dangling
 * later (e.g. `genericGroupCode` is OK because it's a code, not a row id).
 *
 * Fields are sorted alphabetically — this is the canonicalisation rule
 * used by `hashSnapshot`. Keep that in mind when adding fields.
 */
export interface SignedSnapshotItem {
  activeSubstance: string | null;
  boxSize: number | null;
  doseAmount: number | null;
  doseUnit: string | null;
  dosageForm: string | null;
  durationDays: number | null;
  frequencyPerDay: number | null;
  genericGroupCode: string | null;
  id: string;
  instructions: string | null;
  isControlledOrSecured: boolean;
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  prescribedQuantity: number;
  route: string | null;
  strength: string | null;
  structuredDosage: StructuredDosage | null;
  substitutionAllowed: boolean;
  unit: string;
}

export interface SignedSnapshotPayload {
  /** Schema version of *this* snapshot. Always exactly equal to {@link SIGNED_SNAPSHOT_SCHEMA_VERSION} at write time. */
  schemaVersion: SignedSnapshotSchemaVersion;

  /** Mediloop prescription id (same as `prescription_signed_snapshots.prescription_id`). */
  prescriptionId: string;

  countryCode: CountryCode;
  prescriberType: PrescriberType;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;

  patientId: string;
  animalId: string | null;

  /** Prescriber identity at signing time. */
  prescriberUserId: string;
  professionalTenantId: string;
  /** Null for legacy / system-driven flows; never null for human-signed rows. */
  signedByMembershipId: string | null;

  clinicalContext: string | null;

  /** ISO-8601 UTC timestamp. Matches `prescriptions.signed_at` in the same tx. */
  signedAt: string;

  /** Frozen copy of the prescription items, sorted by `id` ascending. */
  items: SignedSnapshotItem[];

  /** Present from schema v2 — verification QR/barcode metadata (references only). */
  documentVerification?: PrescriptionDocumentVerificationMetadata;
}

/**
 * Row shape returned by `PrescriptionSnapshotRepository.findByPrescriptionId`.
 * Mirrors the table 1:1.
 */
export interface PrescriptionSignedSnapshot {
  id: string;
  prescriptionId: string;
  signedAt: string;
  signedByUserId: string;
  signedByTenantId: string;
  signedByMembershipId: string | null;
  snapshot: SignedSnapshotPayload;
  snapshotHash: string;
  createdAt: string;
}

/**
 * Input shape for inserting a snapshot row. The repository computes nothing
 * — the service is expected to build the payload, hash it, and pass both.
 */
export interface CreatePrescriptionSignedSnapshotInput {
  prescriptionId: string;
  signedAt: string;
  signedByUserId: string;
  signedByTenantId: string;
  signedByMembershipId: string | null;
  snapshot: SignedSnapshotPayload;
  snapshotHash: string;
}
