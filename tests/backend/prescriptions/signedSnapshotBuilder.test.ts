/**
 * Unit tests for `signedSnapshotBuilder` — Phase 2 PR 2.
 *
 * Covers:
 *   - `buildSignedSnapshot` copies the right prescription + item fields,
 *     sorts items by id, and stamps the supplied `signedAt`
 *   - `hashSnapshot` is deterministic for the same payload, even if the
 *     items were constructed in a different order
 *   - `hashSnapshot` returns 64-char lowercase hex
 *   - `hashSnapshot` actually changes when any field changes (one-bit
 *     sensitivity)
 *   - re-sorting input items in a different order still produces the
 *     same hash (canonicalisation is meaningful)
 */

import {
  assertEquals,
  assertMatch,
  assertNotEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildSignedSnapshot,
  hashSnapshot,
} from "../../../backend/modules/prescriptions/services/signedSnapshotBuilder.ts";
import type {
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import { SIGNED_SNAPSHOT_SCHEMA_VERSION } from "../../../backend/modules/prescriptions/types/signedSnapshot.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function fakeRx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    countryCode: "FR",
    patientId: "22222222-2222-4222-8222-222222222222",
    animalId: null,
    prescriberUserId: "33333333-3333-4333-8333-333333333333",
    professionalTenantId: "44444444-4444-4444-8444-444444444444",
    createdByMembershipId: "55555555-5555-4555-8555-555555555555",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "clinically_validated",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: "Acute pharyngitis",
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    updatedAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  } as Prescription;
}

function fakeItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    prescriptionId: "11111111-1111-4111-8111-111111111111",
    medicationCode: "3400930000000",
    medicationCodeSystem: "CIP",
    medicationName: "Amoxicillin 500mg",
    activeSubstance: "amoxicillin",
    dosageForm: "capsule",
    strength: "500 mg",
    prescribedQuantity: 60,
    unit: "capsule",
    boxSize: 30,
    doseAmount: 1,
    doseUnit: "capsule",
    frequencyPerDay: 2,
    durationDays: 10,
    route: "oral",
    substitutionAllowed: true,
    genericGroupCode: null,
    isControlledOrSecured: false,
    instructions: "Take with food",
    structuredDosage: null,
    createdAt: "2026-05-13T00:00:00.000Z",
    ...overrides,
  };
}

const SIGNED_AT = "2026-05-13T12:00:00.000Z";

Deno.test({
  ...testOpts,
  name: "buildSignedSnapshot — copies the right fields and stamps signedAt",
  fn() {
    const rx = fakeRx();
    const item = fakeItem();
    const snap = buildSignedSnapshot(rx, [item], SIGNED_AT);

    assertEquals(snap.schemaVersion, SIGNED_SNAPSHOT_SCHEMA_VERSION);
    assertEquals(snap.prescriptionId, rx.id);
    assertEquals(snap.signedAt, SIGNED_AT);
    assertEquals(snap.patientId, rx.patientId);
    assertEquals(snap.prescriberUserId, rx.prescriberUserId);
    assertEquals(snap.professionalTenantId, rx.professionalTenantId);
    assertEquals(snap.signedByMembershipId, rx.createdByMembershipId);
    assertEquals(snap.clinicalContext, rx.clinicalContext);
    assertEquals(snap.items.length, 1);
    assertEquals(snap.items[0].medicationCode, item.medicationCode);
    assertEquals(snap.items[0].prescribedQuantity, item.prescribedQuantity);
  },
});

Deno.test({
  ...testOpts,
  name: "buildSignedSnapshot — sorts items by id ascending (canonical order)",
  fn() {
    const itemA = fakeItem({ id: "aaaaaaaa-0000-4000-8000-000000000001" });
    const itemB = fakeItem({ id: "bbbbbbbb-0000-4000-8000-000000000002" });
    const itemC = fakeItem({ id: "cccccccc-0000-4000-8000-000000000003" });

    const reversed = buildSignedSnapshot(fakeRx(), [itemC, itemA, itemB], SIGNED_AT);
    const inOrder = buildSignedSnapshot(fakeRx(), [itemA, itemB, itemC], SIGNED_AT);

    assertEquals(
      reversed.items.map((i) => i.id),
      [itemA.id, itemB.id, itemC.id],
    );
    assertEquals(reversed.items.map((i) => i.id), inOrder.items.map((i) => i.id));
  },
});

Deno.test({
  ...testOpts,
  name: "hashSnapshot — returns 64-char lowercase hex",
  async fn() {
    const snap = buildSignedSnapshot(fakeRx(), [fakeItem()], SIGNED_AT);
    const hash = await hashSnapshot(snap);
    assertMatch(hash, /^[0-9a-f]{64}$/);
  },
});

Deno.test({
  ...testOpts,
  name: "hashSnapshot — deterministic for the same payload",
  async fn() {
    const snap = buildSignedSnapshot(fakeRx(), [fakeItem()], SIGNED_AT);
    const h1 = await hashSnapshot(snap);
    const h2 = await hashSnapshot(snap);
    assertEquals(h1, h2);
  },
});

Deno.test({
  ...testOpts,
  name:
    "hashSnapshot — invariant under item input ordering (canonicalisation)",
  async fn() {
    const itemA = fakeItem({ id: "aaaaaaaa-0000-4000-8000-000000000001" });
    const itemB = fakeItem({ id: "bbbbbbbb-0000-4000-8000-000000000002" });
    const h1 = await hashSnapshot(
      buildSignedSnapshot(fakeRx(), [itemA, itemB], SIGNED_AT),
    );
    const h2 = await hashSnapshot(
      buildSignedSnapshot(fakeRx(), [itemB, itemA], SIGNED_AT),
    );
    assertEquals(h1, h2);
  },
});

Deno.test({
  ...testOpts,
  name: "hashSnapshot — one-bit sensitivity (changing any field changes hash)",
  async fn() {
    const baseline = await hashSnapshot(
      buildSignedSnapshot(fakeRx(), [fakeItem()], SIGNED_AT),
    );

    // Different signedAt by 1 ms.
    const flippedTime = await hashSnapshot(
      buildSignedSnapshot(fakeRx(), [fakeItem()], "2026-05-13T12:00:00.001Z"),
    );
    assertNotEquals(baseline, flippedTime);

    // Different prescribed quantity.
    const flippedQty = await hashSnapshot(
      buildSignedSnapshot(
        fakeRx(),
        [fakeItem({ prescribedQuantity: 61 })],
        SIGNED_AT,
      ),
    );
    assertNotEquals(baseline, flippedQty);

    // Different patient.
    const flippedPatient = await hashSnapshot(
      buildSignedSnapshot(
        fakeRx({ patientId: "22222222-2222-4222-8222-99999999999A" }),
        [fakeItem()],
        SIGNED_AT,
      ),
    );
    assertNotEquals(baseline, flippedPatient);

    // Different clinical context.
    const flippedCtx = await hashSnapshot(
      buildSignedSnapshot(
        fakeRx({ clinicalContext: "Bronchitis" }),
        [fakeItem()],
        SIGNED_AT,
      ),
    );
    assertNotEquals(baseline, flippedCtx);
  },
});

Deno.test({
  ...testOpts,
  name: "hashSnapshot — sensitive to medication substitution flag",
  async fn() {
    const allowed = await hashSnapshot(
      buildSignedSnapshot(
        fakeRx(),
        [fakeItem({ substitutionAllowed: true })],
        SIGNED_AT,
      ),
    );
    const denied = await hashSnapshot(
      buildSignedSnapshot(
        fakeRx(),
        [fakeItem({ substitutionAllowed: false })],
        SIGNED_AT,
      ),
    );
    assertNotEquals(allowed, denied);
  },
});
