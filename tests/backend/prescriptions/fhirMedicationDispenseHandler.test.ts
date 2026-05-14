/**
 * Phase 2 PR 7 — tests for the FHIR MedicationDispense mirror.
 *
 * Replaces the PR 6b stub tests. Covers all four design choices
 * confirmed pre-PR:
 *
 *   1. Grain — one MedicationDispense per dispensed pharmacy_order_item;
 *      `fhir_resource_links` keyed by mediloopResourceType=
 *      "pharmacy_order_item".
 *
 *   2. Skip set — unavailable / deferred / cancelled / qty<=0 lines
 *      produce no MedicationDispense.
 *
 *   3. Missing mapping policy — Patient/Pharmacy missing -> warn +
 *      return (no HTTP call); MR/Practitioner missing -> emit MD
 *      without that field + warn.
 *
 *   4. Failure granularity — first transport error throws so the
 *      whole outbox event retries; already-mirrored lines hit PUT.
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  createFhirMedicationDispenseHandler,
  isDispensable,
} from "../../../backend/modules/prescriptions/eventHandlers/fhirMedicationDispenseHandler.ts";
import { FhirClientError } from "../../../backend/modules/fhir/fhir.errors.ts";
import type { FhirResource } from "../../../backend/modules/fhir/fhir.types.ts";
import type {
  PharmacyOrder,
  PharmacyOrderItem,
  Prescription,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type { OutboxRecord } from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Constants + factories
// ---------------------------------------------------------------------------

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const RX_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const PHARMACY_TENANT = "44444444-4444-4444-8444-444444444444";
const PRESCRIBER_USER = "55555555-5555-4555-8555-555555555555";
const ITEM_A = "aa000000-0000-4000-8000-000000000001";
const ITEM_B = "bb000000-0000-4000-8000-000000000002";
const RX_ITEM_A = "cc000000-0000-4000-8000-000000000001";
const RX_ITEM_B = "cc000000-0000-4000-8000-000000000002";

const PATIENT_FHIR = "Patient/abc-123";
const ORG_FHIR = "Org/xyz-789";
const MR_FHIR = "MR/medrx-456";
const PRACT_FHIR = "Pract/practitioner-789";

function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: RX_ID,
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: null,
    patientId: PATIENT_ID,
    status: "paid",
    partialOrderReason: null,
    paymentId: "pay-rec-1",
    totalAmount: 100,
    reimbursedAmount: 0,
    patientDueAmount: 100,
    currencyCode: "EUR",
    assembledAt: "2026-05-14T04:00:00.000Z",
    assembledByMembershipId: null,
    lockedForPaymentAt: "2026-05-14T05:00:00.000Z",
    lockedByMembershipId: null,
    createdAt: "2026-05-14T04:00:00.000Z",
    updatedAt: "2026-05-14T05:30:00.000Z",
    paidAt: "2026-05-14T05:30:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    ...overrides,
  };
}

function fakeOrderItem(
  overrides: Partial<PharmacyOrderItem> = {},
): PharmacyOrderItem {
  return {
    id: ITEM_A,
    orderId: ORDER_ID,
    prescriptionItemId: RX_ITEM_A,
    stockItemId: "stk-a",
    dispensedMedicationCode: "CIS-12345",
    dispensedMedicationName: "Doliprane 500mg",
    isGenericSubstitution: false,
    quantity: 30,
    unitPrice: 2.5,
    reimbursementRate: null,
    status: "dispensed",
    unavailableReason: null,
    patientChoice: null,
    createdAt: "2026-05-14T04:30:00.000Z",
    ...overrides,
  };
}

function fakePrescription(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: RX_ID,
    countryCode: "FR",
    patientId: PATIENT_ID,
    animalId: null,
    prescriberUserId: PRESCRIBER_USER,
    professionalTenantId: "doctor-tenant-1",
    createdByMembershipId: null,
    prescriberType: "doctor",
    prescriptionType: "human",
    recurrenceType: "one_time",
    status: "fulfilled",
    secureControlStatus: "not_applicable",
    officialSystemStatus: "not_submitted",
    clinicalContext: "demo",
    officialPrescriptionId: null,
    officialPrescriptionQrPayloadRef: null,
    signedDocumentFileId: null,
    expiresAt: null,
    signedAt: "2026-05-13T10:00:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T09:00:00.000Z",
    updatedAt: "2026-05-14T05:30:00.000Z",
    ...overrides,
  };
}

function fakePrescriptionItem(
  overrides: Partial<PrescriptionItem> = {},
): PrescriptionItem {
  return {
    id: RX_ITEM_A,
    prescriptionId: RX_ID,
    medicationCode: "CIS-12345",
    medicationCodeSystem: "CIS",
    medicationName: "Doliprane 500mg",
    activeSubstance: "paracetamol",
    dosageForm: "tablet",
    strength: "500mg",
    prescribedQuantity: 30,
    unit: "tablets",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: "PARACETAMOL-500",
    isControlledOrSecured: false,
    instructions: null,
    createdAt: "2026-05-13T09:00:00.000Z",
    ...overrides,
  };
}

function fakeRecord(overrides: Partial<OutboxRecord> = {}): OutboxRecord {
  return {
    id: "outbox-evt-1",
    eventType: "order.paid",
    aggregateType: "pharmacy_order",
    aggregateId: ORDER_ID,
    tenantId: PHARMACY_TENANT,
    payload: { orderId: ORDER_ID, paymentRecordId: "rec-1" },
    metadata: {},
    correlationId: null,
    status: "pending",
    attemptCount: 0,
    nextAttemptAt: null,
    lastError: null,
    createdAt: "2026-05-14T05:30:00.000Z",
    updatedAt: "2026-05-14T05:30:00.000Z",
    publishedAt: null,
    ...overrides,
  } as OutboxRecord;
}

// ---------------------------------------------------------------------------
// Mock factory
// ---------------------------------------------------------------------------

interface MockState {
  /** Map fhir_resource_links lookups by composite key. */
  links: Map<string, string>;
  /** Recorded `getFhirId` calls. */
  getFhirIdCalls: Array<{
    mediloopResourceType: string;
    mediloopResourceId: string;
    fhirResourceType: string;
  }>;
  /** Recorded `saveLink` calls. */
  saveLinkCalls: Array<{
    mediloopResourceType: string;
    mediloopResourceId: string;
    fhirResourceType: string;
    fhirResourceId: string;
  }>;
  /** Recorded client.create / client.update calls. */
  fhirCreates: Array<{ resourceType: string; resource: Record<string, unknown> }>;
  fhirUpdates: Array<{
    resourceType: string;
    id: string;
    resource: Record<string, unknown>;
  }>;
}

interface MakeOpts {
  order?: PharmacyOrder | null;
  items?: PharmacyOrderItem[];
  prescription?: Prescription | null;
  prescriptionItems?: PrescriptionItem[];
  /** Seed `fhir_resource_links` lookups. Each entry maps a
   *  composite-key string -> fhir_resource_id. */
  links?: Record<string, string>;
  /** When set, client.create / client.update both throw this. */
  fhirThrows?: unknown;
  /** Throw only on the Nth client call (1-indexed). */
  fhirThrowsOnCall?: { call: number; error: unknown };
  /** Override FHIR enabled. Default true. */
  enabled?: boolean;
}

function linkKey(
  mediloopResourceType: string,
  mediloopResourceId: string,
  fhirResourceType: string,
): string {
  return `${mediloopResourceType}::${mediloopResourceId}::${fhirResourceType}`;
}

function makeHandler(opts: MakeOpts = {}) {
  const state: MockState = {
    links: new Map(),
    getFhirIdCalls: [],
    saveLinkCalls: [],
    fhirCreates: [],
    fhirUpdates: [],
  };
  for (const [k, v] of Object.entries(opts.links ?? {})) {
    state.links.set(k, v);
  }

  const pharmacyOrderRepository = {
    findById: (id: string) =>
      Promise.resolve(
        opts.order === undefined ? null : id === ORDER_ID ? opts.order : null,
      ),
    listItems: () => Promise.resolve(opts.items ?? []),
  };

  const prescriptionRepository = {
    findById: () =>
      Promise.resolve(
        opts.prescription === undefined ? fakePrescription() : opts.prescription,
      ),
    listItems: () =>
      Promise.resolve(
        opts.prescriptionItems ?? [fakePrescriptionItem()],
      ),
  };

  const getFhirId = (input: {
    mediloopResourceType: string;
    mediloopResourceId: string;
    fhirResourceType: string;
  }) => {
    state.getFhirIdCalls.push(input);
    const key = linkKey(
      input.mediloopResourceType,
      input.mediloopResourceId,
      input.fhirResourceType,
    );
    return Promise.resolve(state.links.get(key) ?? null);
  };

  const saveLink = (input: {
    tenantId?: string;
    mediloopResourceType: string;
    mediloopResourceId: string;
    fhirResourceType: string;
    fhirResourceId: string;
    fhirVersion?: string;
  }) => {
    state.saveLinkCalls.push({
      mediloopResourceType: input.mediloopResourceType,
      mediloopResourceId: input.mediloopResourceId,
      fhirResourceType: input.fhirResourceType,
      fhirResourceId: input.fhirResourceId,
    });
    state.links.set(
      linkKey(
        input.mediloopResourceType,
        input.mediloopResourceId,
        input.fhirResourceType,
      ),
      input.fhirResourceId,
    );
    return Promise.resolve();
  };

  const fhirClient = {
    create: (resourceType: string, resource: FhirResource) => {
      state.fhirCreates.push({
        resourceType,
        resource: resource as unknown as Record<string, unknown>,
      });
      const callIdx = state.fhirCreates.length + state.fhirUpdates.length;
      if (
        opts.fhirThrowsOnCall &&
        opts.fhirThrowsOnCall.call === callIdx
      ) {
        return Promise.reject(opts.fhirThrowsOnCall.error);
      }
      if (opts.fhirThrows) return Promise.reject(opts.fhirThrows);
      // Echo back a deterministic id so we can assert it
      // round-trips into saveLink.
      const newId = `fhir-md-${state.fhirCreates.length}`;
      return Promise.resolve({
        ...resource,
        id: newId,
      } as unknown as FhirResource);
    },
    update: (resourceType: string, id: string, resource: FhirResource) => {
      state.fhirUpdates.push({
        resourceType,
        id,
        resource: resource as unknown as Record<string, unknown>,
      });
      const callIdx = state.fhirCreates.length + state.fhirUpdates.length;
      if (
        opts.fhirThrowsOnCall &&
        opts.fhirThrowsOnCall.call === callIdx
      ) {
        return Promise.reject(opts.fhirThrowsOnCall.error);
      }
      if (opts.fhirThrows) return Promise.reject(opts.fhirThrows);
      return Promise.resolve({ ...resource, id } as unknown as FhirResource);
    },
  };

  const handler = createFhirMedicationDispenseHandler({
    pharmacyOrderRepository,
    prescriptionRepository,
    getFhirId,
    saveLink,
    fhirClient,
    isEnabled: () => opts.enabled ?? true,
  });

  return { handler, state };
}

function presentMappings(): Record<string, string> {
  return {
    [linkKey("patient", PATIENT_ID, "Patient")]: PATIENT_FHIR,
    [linkKey("tenant", PHARMACY_TENANT, "Organization")]: ORG_FHIR,
    [linkKey("prescription", RX_ID, "MedicationRequest")]: MR_FHIR,
    [linkKey("user", PRESCRIBER_USER, "Practitioner")]: PRACT_FHIR,
  };
}

// ===========================================================================
// supports()
// ===========================================================================

Deno.test({
  ...testOpts,
  name: "supports() matches order.paid only",
  fn() {
    const { handler } = makeHandler();
    assertStrictEquals(handler.supports(fakeRecord()), true);
    assertStrictEquals(
      handler.supports(fakeRecord({ eventType: "order.payment_failed" })),
      false,
    );
    assertStrictEquals(
      handler.supports(fakeRecord({ eventType: "prescription.signed" })),
      false,
    );
  },
});

// ===========================================================================
// isDispensable() — the exported skip-filter helper
// ===========================================================================

Deno.test({
  ...testOpts,
  name: "isDispensable — includes 'dispensed' with positive qty",
  fn() {
    assertStrictEquals(isDispensable(fakeOrderItem()), true);
  },
});

Deno.test({
  ...testOpts,
  name: "isDispensable — includes 'substituted' (generic) with positive qty",
  fn() {
    assertStrictEquals(
      isDispensable(fakeOrderItem({ status: "substituted" })),
      true,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "isDispensable — skips unavailable, deferred, cancelled, selected",
  fn() {
    for (const status of ["unavailable", "deferred", "cancelled", "selected"] as const) {
      assertStrictEquals(
        isDispensable(fakeOrderItem({ status })),
        false,
        `status=${status} should be skipped`,
      );
    }
  },
});

Deno.test({
  ...testOpts,
  name: "isDispensable — skips quantity = 0 even when status=dispensed",
  fn() {
    assertStrictEquals(isDispensable(fakeOrderItem({ quantity: 0 })), false);
  },
});

// ===========================================================================
// Happy path
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — happy path: POSTs MedicationDispense per dispensable line with full mappings (patient + pharmacy + MR + practitioner + coded medication)",
  async fn() {
    const items = [
      fakeOrderItem(),
      fakeOrderItem({
        id: ITEM_B,
        prescriptionItemId: RX_ITEM_B,
        dispensedMedicationCode: "CIS-99999",
        dispensedMedicationName: "Spasfon 80mg",
        quantity: 20,
        status: "substituted",
        isGenericSubstitution: true,
      }),
    ];
    const prescriptionItems = [
      fakePrescriptionItem(),
      fakePrescriptionItem({
        id: RX_ITEM_B,
        medicationCode: "CIS-11111",
        medicationCodeSystem: "CIS",
        medicationName: "Phloroglucinol 80mg",
      }),
    ];
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items,
      prescription: fakePrescription(),
      prescriptionItems,
      links: presentMappings(),
    });

    await handler.handle(fakeRecord());

    // Two CREATE calls (one per line) -> two saveLink calls.
    assertStrictEquals(state.fhirCreates.length, 2);
    assertStrictEquals(state.fhirUpdates.length, 0);
    assertStrictEquals(state.saveLinkCalls.length, 2);

    // First call — dispensed line, with all references populated.
    const c0 = state.fhirCreates[0];
    assertStrictEquals(c0.resourceType, "MedicationDispense");
    const r0 = c0.resource;
    assertStrictEquals(
      (r0.subject as { reference: string }).reference,
      `Patient/${PATIENT_FHIR}`,
    );
    const perf0 = r0.performer as Array<{ actor: { reference: string } }>;
    // Performer order: Organization, then Practitioner.
    assertStrictEquals(perf0[0].actor.reference, `Organization/${ORG_FHIR}`);
    assertStrictEquals(perf0[1].actor.reference, `Practitioner/${PRACT_FHIR}`);
    const auth0 = r0.authorizingPrescription as Array<{ reference: string }>;
    assertStrictEquals(auth0[0].reference, `MedicationRequest/${MR_FHIR}`);
    // Coded medicationCodeableConcept fed from the prescription item.
    const med0 = r0.medicationCodeableConcept as {
      text: string;
      coding: Array<{ system: string; code: string }>;
    };
    assertStrictEquals(med0.text, "Doliprane 500mg");
    assertStrictEquals(med0.coding[0].code, "CIS-12345");
    assert(med0.coding[0].system.includes("fr-cis"));
    // Quantity carries the numeric dispensed amount.
    const qty0 = r0.quantity as { value: number };
    assertStrictEquals(qty0.value, 30);
    assertStrictEquals(r0.whenHandedOver, "2026-05-14T05:30:00.000Z");
    // Identifier is the pharmacy_order_item.id (the idempotency key).
    const id0 = r0.identifier as Array<{ value: string }>;
    assertStrictEquals(id0[0].value, ITEM_A);

    // Second call — generic substitution. Dispensed code differs
    // from prescribed code; we pair the DISPENSED code with the
    // prescription's code SYSTEM.
    const r1 = state.fhirCreates[1].resource;
    const med1 = r1.medicationCodeableConcept as {
      text: string;
      coding: Array<{ system: string; code: string }>;
    };
    assertStrictEquals(med1.text, "Spasfon 80mg");
    assertStrictEquals(med1.coding[0].code, "CIS-99999");
    assert(med1.coding[0].system.includes("fr-cis"));

    // saveLink rows: one per line, keyed on pharmacy_order_item.
    assertEquals(state.saveLinkCalls.map((s) => s.mediloopResourceId), [
      ITEM_A,
      ITEM_B,
    ]);
    assertEquals(
      state.saveLinkCalls.every((s) =>
        s.mediloopResourceType === "pharmacy_order_item" &&
        s.fhirResourceType === "MedicationDispense"
      ),
      true,
    );
  },
});

// ===========================================================================
// Idempotency — replay turns POST into PUT
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — replay: existing fhir_resource_link for an item -> PUT (idempotent), no new POST",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      prescription: fakePrescription(),
      prescriptionItems: [fakePrescriptionItem()],
      links: {
        ...presentMappings(),
        // Pre-existing MD link for the order item.
        [linkKey("pharmacy_order_item", ITEM_A, "MedicationDispense")]:
          "fhir-md-existing",
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 0);
    assertStrictEquals(state.fhirUpdates.length, 1);
    assertStrictEquals(state.fhirUpdates[0].id, "fhir-md-existing");
    // saveLink is still called (upsert) to keep the row fresh.
    assertStrictEquals(state.saveLinkCalls.length, 1);
    assertStrictEquals(state.saveLinkCalls[0].fhirResourceId, "fhir-md-existing");
  },
});

// ===========================================================================
// Skip set
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — skips unavailable/deferred/cancelled/qty=0 lines; only dispenses dispensable lines",
  async fn() {
    const items = [
      fakeOrderItem({ id: "skip-a", status: "unavailable", quantity: 0 }),
      fakeOrderItem({ id: "skip-b", status: "deferred", quantity: 0 }),
      fakeOrderItem({ id: "skip-c", status: "cancelled", quantity: 5 }),
      fakeOrderItem({ id: "skip-d", status: "dispensed", quantity: 0 }),
      fakeOrderItem({ id: "keep-e", status: "dispensed", quantity: 10 }),
    ];
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items,
      links: presentMappings(),
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 1);
    assertStrictEquals(
      (state.fhirCreates[0].resource.identifier as Array<{ value: string }>)[0]
        .value,
      "keep-e",
    );
    assertStrictEquals(state.saveLinkCalls.length, 1);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — ALL lines are skip-set -> no HTTP call, no saveLink, returns success (publisher marks event published)",
  async fn() {
    const items = [
      fakeOrderItem({ status: "unavailable", quantity: 0 }),
      fakeOrderItem({ id: ITEM_B, status: "deferred", quantity: 0 }),
    ];
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items,
      links: presentMappings(),
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 0);
    assertStrictEquals(state.fhirUpdates.length, 0);
    assertStrictEquals(state.saveLinkCalls.length, 0);
  },
});

// ===========================================================================
// Missing required mappings — graceful skip
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — missing Patient mapping -> warn + return success (NO HTTP, NO saveLink)",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      links: {
        // Only Pharmacy + MR + Practitioner; Patient missing.
        [linkKey("tenant", PHARMACY_TENANT, "Organization")]: ORG_FHIR,
        [linkKey("prescription", RX_ID, "MedicationRequest")]: MR_FHIR,
        [linkKey("user", PRESCRIBER_USER, "Practitioner")]: PRACT_FHIR,
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 0);
    assertStrictEquals(state.fhirUpdates.length, 0);
    assertStrictEquals(state.saveLinkCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — missing Pharmacy Organization mapping -> warn + return success (NO HTTP, NO saveLink)",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      links: {
        [linkKey("patient", PATIENT_ID, "Patient")]: PATIENT_FHIR,
        // tenant -> Organization missing.
        [linkKey("prescription", RX_ID, "MedicationRequest")]: MR_FHIR,
        [linkKey("user", PRESCRIBER_USER, "Practitioner")]: PRACT_FHIR,
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 0);
    assertStrictEquals(state.fhirUpdates.length, 0);
    assertStrictEquals(state.saveLinkCalls.length, 0);
  },
});

// ===========================================================================
// Missing optional mappings — proceed without field + warn
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — missing MedicationRequest mapping -> emit MD WITHOUT authorizingPrescription (warn, but proceed)",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      links: {
        [linkKey("patient", PATIENT_ID, "Patient")]: PATIENT_FHIR,
        [linkKey("tenant", PHARMACY_TENANT, "Organization")]: ORG_FHIR,
        // MR missing.
        [linkKey("user", PRESCRIBER_USER, "Practitioner")]: PRACT_FHIR,
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 1);
    const r = state.fhirCreates[0].resource;
    assertStrictEquals("authorizingPrescription" in r, false);
    // Practitioner still present.
    const perf = r.performer as Array<{ actor: { reference: string } }>;
    assertStrictEquals(perf.length, 2);
    assertStrictEquals(perf[1].actor.reference, `Practitioner/${PRACT_FHIR}`);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — missing Practitioner mapping -> emit MD WITHOUT Practitioner performer (warn, but proceed); MR still linked",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      links: {
        [linkKey("patient", PATIENT_ID, "Patient")]: PATIENT_FHIR,
        [linkKey("tenant", PHARMACY_TENANT, "Organization")]: ORG_FHIR,
        [linkKey("prescription", RX_ID, "MedicationRequest")]: MR_FHIR,
        // Practitioner missing.
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 1);
    const r = state.fhirCreates[0].resource;
    const perf = r.performer as Array<{ actor: { reference: string } }>;
    assertStrictEquals(perf.length, 1);
    assertStrictEquals(perf[0].actor.reference, `Organization/${ORG_FHIR}`);
    // MR link still present.
    const auth = r.authorizingPrescription as Array<{ reference: string }>;
    assertStrictEquals(auth[0].reference, `MedicationRequest/${MR_FHIR}`);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — prescription row vanished entirely -> emit MDs without Practitioner performer or coded medication (text fallback only)",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      prescription: null,
      prescriptionItems: [],
      links: {
        [linkKey("patient", PATIENT_ID, "Patient")]: PATIENT_FHIR,
        [linkKey("tenant", PHARMACY_TENANT, "Organization")]: ORG_FHIR,
        [linkKey("prescription", RX_ID, "MedicationRequest")]: MR_FHIR,
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(state.fhirCreates.length, 1);
    const r = state.fhirCreates[0].resource;
    const med = r.medicationCodeableConcept as {
      text: string;
      coding?: unknown;
    };
    // No coded representation because we couldn't recover the
    // prescription item's medicationCodeSystem.
    assertStrictEquals(med.text, "Doliprane 500mg");
    assertStrictEquals("coding" in med, false);
    const perf = r.performer as Array<{ actor: { reference: string } }>;
    // Only Organization (no Practitioner because we couldn't look
    // up the prescriber).
    assertStrictEquals(perf.length, 1);
  },
});

// ===========================================================================
// Failure granularity — transport error propagation
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — transport error (network/5xx) on the FIRST line -> throws so outbox retries the whole event",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [
        fakeOrderItem(),
        fakeOrderItem({ id: ITEM_B, prescriptionItemId: RX_ITEM_B }),
      ],
      prescriptionItems: [
        fakePrescriptionItem(),
        fakePrescriptionItem({ id: RX_ITEM_B }),
      ],
      links: presentMappings(),
      fhirThrowsOnCall: {
        call: 1,
        error: new FhirClientError("Service Unavailable", 503),
      },
    });

    await assertRejects(
      () => handler.handle(fakeRecord()),
      FhirClientError,
      "Service Unavailable",
    );
    // Only one HTTP attempt before the throw — second line never ran.
    assertStrictEquals(state.fhirCreates.length, 1);
    assertStrictEquals(state.saveLinkCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — transport error on the SECOND line -> first line's link IS saved; throw still propagates (replay PUTs the first line)",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [
        fakeOrderItem(),
        fakeOrderItem({ id: ITEM_B, prescriptionItemId: RX_ITEM_B }),
      ],
      prescriptionItems: [
        fakePrescriptionItem(),
        fakePrescriptionItem({ id: RX_ITEM_B }),
      ],
      links: presentMappings(),
      fhirThrowsOnCall: {
        call: 2,
        error: new FhirClientError("Internal Server Error", 500),
      },
    });

    await assertRejects(
      () => handler.handle(fakeRecord()),
      FhirClientError,
    );
    // First line saved its link successfully BEFORE the second throw.
    assertStrictEquals(state.fhirCreates.length, 2);
    assertStrictEquals(state.saveLinkCalls.length, 1);
    assertStrictEquals(state.saveLinkCalls[0].mediloopResourceId, ITEM_A);

    // On retry the first line should PUT (existing link saved
    // above) and the second line should POST again. The throw was
    // pinned to call #2 of the FIRST invocation; the retry runs
    // calls #3 (PUT) and #4 (POST) and completes cleanly. This is
    // the exact "idempotent replay" contract: retries converge
    // onto a fully-mirrored state.
    await handler.handle(fakeRecord());
    assertStrictEquals(state.fhirUpdates.length, 1);
    assertStrictEquals(state.fhirUpdates[0].id, "fhir-md-1");
    // Second-line POST landed; total CREATEs is now 3 (two from
    // the first invocation + one for the second item on the retry).
    assertStrictEquals(state.fhirCreates.length, 3);
    // Both lines now have saved links.
    assertStrictEquals(state.saveLinkCalls.length, 3);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — fatal 4xx (e.g. 400 bad resource) still throws so the outbox publisher records repeated failures and eventually dead-letters",
  async fn() {
    const { handler } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      links: presentMappings(),
      fhirThrows: new FhirClientError("Bad Request", 400),
    });
    await assertRejects(() => handler.handle(fakeRecord()), FhirClientError);
  },
});

// ===========================================================================
// Order / event resolution edge cases
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — order vanished between event emission and handler run -> warn + return success (no retry storm)",
  async fn() {
    const { handler, state } = makeHandler({
      order: null,
      items: [],
      links: presentMappings(),
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(state.fhirCreates.length, 0);
    assertStrictEquals(state.saveLinkCalls.length, 0);
  },
});

Deno.test({
  ...testOpts,
  name:
    "handle — FHIR disabled (isEnabled returns false) -> short-circuit; no lookups, no HTTP",
  async fn() {
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items: [fakeOrderItem()],
      links: presentMappings(),
      enabled: false,
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(state.fhirCreates.length, 0);
    assertStrictEquals(state.fhirUpdates.length, 0);
    assertStrictEquals(state.getFhirIdCalls.length, 0);
    assertStrictEquals(state.saveLinkCalls.length, 0);
  },
});

// ===========================================================================
// Partial fulfilment — some lines dispensed, some unavailable; only dispensed lines mirror
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — partial fulfilment: 2 dispensed + 1 unavailable -> exactly 2 MDs; unavailable line gets no MD and no link",
  async fn() {
    const items = [
      fakeOrderItem({ id: "p1", quantity: 30 }),
      fakeOrderItem({
        id: "p2",
        prescriptionItemId: RX_ITEM_B,
        status: "substituted",
        isGenericSubstitution: true,
        quantity: 10,
      }),
      fakeOrderItem({
        id: "p3",
        prescriptionItemId: "rx-item-3",
        status: "unavailable",
        quantity: 0,
      }),
    ];
    const prescriptionItems = [
      fakePrescriptionItem(),
      fakePrescriptionItem({ id: RX_ITEM_B }),
      fakePrescriptionItem({ id: "rx-item-3" }),
    ];
    const { handler, state } = makeHandler({
      order: fakeOrder(),
      items,
      prescriptionItems,
      links: presentMappings(),
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(state.fhirCreates.length, 2);
    assertEquals(
      state.saveLinkCalls.map((s) => s.mediloopResourceId).sort(),
      ["p1", "p2"].sort(),
    );
  },
});

// ===========================================================================
// FhirClient.update returns no id -> defensive guard
// ===========================================================================

Deno.test({
  ...testOpts,
  name:
    "handle — FHIR server returned an object without an id -> throws (would otherwise corrupt fhir_resource_links)",
  async fn() {
    // Custom client that returns an empty body.
    const items = [fakeOrderItem()];
    const linkState = new Map<string, string>();
    for (const [k, v] of Object.entries(presentMappings())) linkState.set(k, v);

    const handler = createFhirMedicationDispenseHandler({
      pharmacyOrderRepository: {
        findById: () => Promise.resolve(fakeOrder()),
        listItems: () => Promise.resolve(items),
      },
      prescriptionRepository: {
        findById: () => Promise.resolve(fakePrescription()),
        listItems: () => Promise.resolve([fakePrescriptionItem()]),
      },
      getFhirId: (input) =>
        Promise.resolve(
          linkState.get(
            linkKey(
              input.mediloopResourceType,
              input.mediloopResourceId,
              input.fhirResourceType,
            ),
          ) ?? null,
        ),
      saveLink: () => Promise.resolve(),
      fhirClient: {
        create: () =>
          // Missing id — must surface as a thrown Error so the
          // outbox retries.
          Promise.resolve({ resourceType: "MedicationDispense" } as FhirResource),
        update: () => Promise.reject(new Error("should not be called")),
      },
      isEnabled: () => true,
    });

    await assertRejects(
      () => handler.handle(fakeRecord()),
      Error,
      "did not return a resource id",
    );
  },
});
