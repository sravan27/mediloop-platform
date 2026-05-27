/**
 * Phase 2 PR 7 — unit tests for the real `fhirMedicationDispenseHandler`.
 *
 * Replaces the no-op stub tests from PR 6b. Every behaviour
 * documented in the handler's design Q&A is pinned here:
 *
 *   - supports() matches order.paid (and ONLY order.paid)
 *   - FHIR_ENABLED=false short-circuits
 *   - order vanished -> log + success (no retry)
 *   - happy path: one MD per dispensed line, fhir_resource_links
 *     row per line, MR linkage when available, Practitioner
 *     attribution when membership chain resolves
 *   - inclusion filter: kind=unavailable, kind=deferred,
 *     quantity=0, status!='dispensed' lines are skipped
 *   - generic substitution: dispensedMedicationCode flows through
 *     to medicationCodeableConcept.coding[]
 *   - idempotency: existing fhir_resource_links row -> PUT not POST
 *   - missing-mapping policy:
 *       * Patient missing -> warn + return for whole event
 *       * Pharmacy Organization missing -> warn + return for whole event
 *       * MedicationRequest missing -> emit MDs WITHOUT
 *         authorizingPrescription
 *       * Practitioner missing (any link in chain) -> emit MDs
 *         with Organization-only performer
 *   - all-or-nothing on transport failure: per-line throw bubbles
 *     out so the outbox retries the whole event
 *   - non-retryable 4xx still throws (so outbox can dead-letter)
 */

import {
  assert,
  assertEquals,
  assertRejects,
  assertStrictEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createFhirMedicationDispenseHandler } from "../../../backend/modules/prescriptions/eventHandlers/fhirMedicationDispenseHandler.ts";
import { FhirClientError } from "../../../backend/modules/fhir/fhir.errors.ts";
import type {
  PharmacyOrder,
  PharmacyOrderItem,
  PrescriptionItem,
} from "../../../backend/modules/prescriptions/types/index.ts";
import type {
  OutboxEventHandler,
  OutboxRecord,
} from "../../../backend/modules/shared/events/outbox.types.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

// ---------------------------------------------------------------------------
// Constants & factories
// ---------------------------------------------------------------------------

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const RX_ID = "22222222-2222-4222-8222-222222222222";
const PATIENT_ID = "33333333-3333-4333-8333-333333333333";
const PHARMACY_TENANT = "44444444-4444-4444-8444-444444444444";
const MEMBERSHIP_ID = "55555555-5555-4555-8555-555555555555";
const PHARMACIST_USER_ID = "66666666-6666-4666-8666-666666666666";

const ITEM_A = "aa000000-0000-4000-8000-000000000001";
const ITEM_B = "bb000000-0000-4000-8000-000000000002";
const ITEM_C = "cc000000-0000-4000-8000-000000000003";

const RX_ITEM_A = "rx-item-a";
const RX_ITEM_B = "rx-item-b";
const RX_ITEM_C = "rx-item-c";
function fakeOrder(overrides: Partial<PharmacyOrder> = {}): PharmacyOrder {
  return {
    id: ORDER_ID,
    prescriptionId: RX_ID,
    refillRequestId: null,
    pharmacyTenantId: PHARMACY_TENANT,
    createdByMembershipId: MEMBERSHIP_ID,
    assembledByMembershipId: MEMBERSHIP_ID,
    lockedByMembershipId: MEMBERSHIP_ID,
    patientId: PATIENT_ID,
    status: "paid",
    partialOrderReason: null,
    paymentId: "payment-rec-1",
    totalAmount: 75,
    reimbursedAmount: 0,
    patientDueAmount: 75,
    currencyCode: "EUR",
    assembledAt: "2026-05-13T04:00:00.000Z",
    lockedForPaymentAt: "2026-05-13T05:00:00.000Z",
    paidAt: "2026-05-14T01:30:00.000Z",
    cancelledAt: null,
    cancellationReason: null,
    createdAt: "2026-05-13T04:00:00.000Z",
    updatedAt: "2026-05-14T01:30:00.000Z",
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
    stockItemId: "stock-1",
    dispensedMedicationCode: "CIS-12345",
    dispensedMedicationName: "Doliprane 500mg",
    isGenericSubstitution: false,
    quantity: 30,
    unitPrice: 2.5,
    reimbursementRate: null,
    status: "dispensed",
    unavailableReason: null,
    patientChoice: null,
    createdAt: "2026-05-13T04:30:00.000Z",
    ...overrides,
  };
}

function fakeRxItem(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    id: RX_ITEM_A,
    prescriptionId: RX_ID,
    medicationCode: "CIS-12345",
    medicationCodeSystem: "CIP13",
    medicationName: "Doliprane 500mg",
    activeSubstance: "paracetamol",
    dosageForm: "tablet",
    strength: "500mg",
    prescribedQuantity: 30,
    unit: "tablet",
    boxSize: null,
    doseAmount: null,
    doseUnit: null,
    frequencyPerDay: null,
    durationDays: null,
    route: null,
    substitutionAllowed: true,
    genericGroupCode: "GG-PARA",
    isControlledOrSecured: false,
    instructions: null,
    structuredDosage: null,
    createdAt: "2026-05-13T03:00:00.000Z",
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
    payload: {
      orderId: ORDER_ID,
      paymentRecordId: "payment-rec-1",
    },
    metadata: {},
    correlationId: null,
    status: "publishing",
    retryCount: 0,
    nextAttemptAt: new Date().toISOString(),
    lastError: null,
    createdAt: new Date().toISOString(),
    publishedAt: null,
    ...overrides,
  } as OutboxRecord;
}

// ---------------------------------------------------------------------------
// Scenario builder
// ---------------------------------------------------------------------------

interface ScenarioOptions {
  /** Order returned by `orderRepo.findById`. Pass `null` to simulate
   *  "order vanished". Undefined falls back to a default paid order. */
  order?: PharmacyOrder | null;
  /** Order items returned by `orderRepo.listItems`. */
  items?: PharmacyOrderItem[];
  /** Prescription items returned by `rxRepo.listItems`. */
  rxItems?: PrescriptionItem[];
  /**
   * Per-fhir-resource-type override for getFhirId(). Undefined for
   * a key means "use the canned default for that type" (Patient,
   * Organization, MedicationRequest, Practitioner all map to
   * non-null defaults). `null` explicitly disables that mapping.
   *
   * MedicationDispense responses control the idempotency path:
   * non-null -> PUT, null -> POST.
   */
  fhirIds?: {
    patient?: string | null;
    organization?: string | null;
    medicationRequest?: string | null;
    practitioner?: string | null;
    medicationDispense?: Record<string, string | null>;
  };
  /** Membership lookup outcome. Undefined -> returns PHARMACIST_USER_ID;
   *  null -> returns null (revoked / missing membership row). */
  membershipUserId?: string | null;
  /** Make the FHIR client.create throw on call number N (1-indexed).
   *  Used for the "transport failure mid-event" test. */
  createThrowsOnCall?: { call: number; error: Error };
  updateThrowsOnCall?: { call: number; error: Error };
  fhirEnabled?: boolean;
}

interface ScenarioCalls {
  findById: string[];
  listItems: string[];
  rxListItems: string[];
  membershipLookups: string[];
  getFhirId: Array<{
    mediloopResourceType: string;
    mediloopResourceId: string;
    fhirResourceType: string;
  }>;
  create: Array<{ resourceType: string; resource: Record<string, unknown> }>;
  update: Array<{
    resourceType: string;
    id: string;
    resource: Record<string, unknown>;
  }>;
  saveLink: Array<{
    mediloopResourceType: string;
    mediloopResourceId: string;
    fhirResourceType: string;
    fhirResourceId: string;
  }>;
}

function makeHandler(opts: ScenarioOptions = {}): {
  handler: OutboxEventHandler;
  calls: ScenarioCalls;
} {
  const calls: ScenarioCalls = {
    findById: [],
    listItems: [],
    rxListItems: [],
    membershipLookups: [],
    getFhirId: [],
    create: [],
    update: [],
    saveLink: [],
  };

  const fhirIds = opts.fhirIds ?? {};
  let createCallCount = 0;
  let updateCallCount = 0;

  const handler = createFhirMedicationDispenseHandler({
    fhirClient: {
      create: (resourceType, resource) => {
        createCallCount++;
        calls.create.push({
          resourceType,
          resource: resource as Record<string, unknown>,
        });
        if (
          opts.createThrowsOnCall &&
          opts.createThrowsOnCall.call === createCallCount
        ) {
          return Promise.reject(opts.createThrowsOnCall.error);
        }
        const fhirId = `fhir-md-new-${createCallCount}`;
        return Promise.resolve({ id: fhirId } as never);
      },
      update: (resourceType, id, resource) => {
        updateCallCount++;
        calls.update.push({
          resourceType,
          id,
          resource: resource as Record<string, unknown>,
        });
        if (
          opts.updateThrowsOnCall &&
          opts.updateThrowsOnCall.call === updateCallCount
        ) {
          return Promise.reject(opts.updateThrowsOnCall.error);
        }
        return Promise.resolve({ id } as never);
      },
    },
    orderRepository: {
      findById: (id) => {
        calls.findById.push(id);
        return Promise.resolve(
          opts.order === undefined ? fakeOrder() : opts.order,
        );
      },
      listItems: (orderId) => {
        calls.listItems.push(orderId);
        return Promise.resolve(opts.items ?? [fakeOrderItem()]);
      },
    },
    prescriptionRepository: {
      listItems: (rxId) => {
        calls.rxListItems.push(rxId);
        return Promise.resolve(opts.rxItems ?? [fakeRxItem()]);
      },
    },
    membershipLookup: {
      findUserIdForMembership: (id) => {
        calls.membershipLookups.push(id);
        return Promise.resolve(
          opts.membershipUserId === undefined
            ? PHARMACIST_USER_ID
            : opts.membershipUserId,
        );
      },
    },
    getFhirId: (input) => {
      calls.getFhirId.push(input);
      switch (input.fhirResourceType) {
        case "Patient":
          return Promise.resolve(
            fhirIds.patient === undefined ? "patient-fhir-1" : fhirIds.patient,
          );
        case "Organization":
          return Promise.resolve(
            fhirIds.organization === undefined
              ? "org-fhir-1"
              : fhirIds.organization,
          );
        case "MedicationRequest":
          return Promise.resolve(
            fhirIds.medicationRequest === undefined
              ? "mr-fhir-1"
              : fhirIds.medicationRequest,
          );
        case "Practitioner":
          return Promise.resolve(
            fhirIds.practitioner === undefined
              ? "practitioner-fhir-1"
              : fhirIds.practitioner,
          );
        case "MedicationDispense": {
          const map = fhirIds.medicationDispense ?? {};
          const mapped = map[input.mediloopResourceId];
          return Promise.resolve(mapped ?? null);
        }
        default:
          return Promise.resolve(null);
      }
    },
    saveLink: (input) => {
      calls.saveLink.push({
        mediloopResourceType: input.mediloopResourceType,
        mediloopResourceId: input.mediloopResourceId,
        fhirResourceType: input.fhirResourceType,
        fhirResourceId: input.fhirResourceId,
      });
      return Promise.resolve();
    },
    isEnabled: () => opts.fhirEnabled ?? true,
  });

  return { handler, calls };
}

// ---------------------------------------------------------------------------
// supports()
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "supports() matches order.paid (and ONLY order.paid)",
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
    assertStrictEquals(
      handler.supports(fakeRecord({ eventType: "order.payment_requested" })),
      false,
    );
  },
});

// ---------------------------------------------------------------------------
// FHIR_ENABLED=false
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "FHIR disabled (FHIR_ENABLED!=true) -> short-circuits, no DB/HTTP work",
  async fn() {
    const { handler, calls } = makeHandler({ fhirEnabled: false });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.findById.length, 0);
    assertStrictEquals(calls.listItems.length, 0);
    assertStrictEquals(calls.create.length, 0);
    assertStrictEquals(calls.update.length, 0);
    assertStrictEquals(calls.saveLink.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Order vanished
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "Order not found -> log + return (NO throw, NO retry)",
  async fn() {
    const { handler, calls } = makeHandler({ order: null });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.findById.length, 1);
    assertStrictEquals(calls.create.length, 0);
    assertStrictEquals(calls.update.length, 0);
    assertStrictEquals(calls.saveLink.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Happy path — single dispensed item
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Happy path — one dispensed item -> POST MedicationDispense + save fhir_resource_links",
  async fn() {
    const { handler, calls } = makeHandler();
    await handler.handle(fakeRecord());

    assertStrictEquals(calls.create.length, 1);
    assertStrictEquals(calls.update.length, 0);
    const { resourceType, resource } = calls.create[0];
    assertStrictEquals(resourceType, "MedicationDispense");
    assertStrictEquals(resource.resourceType, "MedicationDispense");
    assertStrictEquals(resource.status, "completed");
    assertEquals(
      (resource as { subject: { reference: string } }).subject.reference,
      "Patient/patient-fhir-1",
    );
    const performer = resource.performer as Array<{ actor: { reference: string } }>;
    assertStrictEquals(performer.length, 2);
    assertStrictEquals(
      performer[0].actor.reference,
      "Organization/org-fhir-1",
    );
    assertStrictEquals(
      performer[1].actor.reference,
      "Practitioner/practitioner-fhir-1",
    );
    const authorizing = resource.authorizingPrescription as
      | Array<{ reference: string }>
      | undefined;
    assertEquals(authorizing?.[0].reference, "MedicationRequest/mr-fhir-1");
    const quantity = resource.quantity as { value: number; unit?: string };
    assertStrictEquals(quantity.value, 30);
    assertStrictEquals(quantity.unit, "tablet");
    // identifier uses pharmacy_order_item.id (NOT order.id) — per Choice 1.A.
    const identifier = resource.identifier as Array<{ value: string }>;
    assertStrictEquals(identifier[0].value, ITEM_A);
    // whenHandedOver = order.paidAt
    assertStrictEquals(resource.whenHandedOver, "2026-05-14T01:30:00.000Z");

    assertStrictEquals(calls.saveLink.length, 1);
    assertEquals(calls.saveLink[0], {
      mediloopResourceType: "pharmacy_order_item",
      mediloopResourceId: ITEM_A,
      fhirResourceType: "MedicationDispense",
      fhirResourceId: "fhir-md-new-1",
    });
  },
});

// ---------------------------------------------------------------------------
// Inclusion filter — skip kind=unavailable, kind=deferred, qty=0, status!=dispensed
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Inclusion filter — kind=unavailable / kind=deferred / qty=0 / status!=dispensed are SKIPPED",
  async fn() {
    // Build a mixed bag: 1 dispensed (mirror), 4 skipped lines.
    const dispensed = fakeOrderItem({
      id: ITEM_A,
      prescriptionItemId: RX_ITEM_A,
      status: "dispensed",
      quantity: 30,
    });
    const unavailable = fakeOrderItem({
      id: ITEM_B,
      prescriptionItemId: RX_ITEM_B,
      status: "unavailable",
      quantity: 0,
      dispensedMedicationName: "(unavailable)",
    });
    const deferred = fakeOrderItem({
      id: ITEM_C,
      prescriptionItemId: RX_ITEM_C,
      status: "deferred",
      quantity: 0,
      dispensedMedicationName: "(deferred)",
    });
    const zeroQty = fakeOrderItem({
      id: "dd000000-0000-4000-8000-000000000004",
      prescriptionItemId: "rx-item-d",
      status: "dispensed",
      quantity: 0,
      dispensedMedicationName: "(zero qty)",
    });
    const partiallyFilled = fakeOrderItem({
      id: "ee000000-0000-4000-8000-000000000005",
      prescriptionItemId: "rx-item-e",
      status: "partially_dispensed" as PharmacyOrderItem["status"],
      quantity: 5,
      dispensedMedicationName: "(partial)",
    });

    const { handler, calls } = makeHandler({
      items: [dispensed, unavailable, deferred, zeroQty, partiallyFilled],
      rxItems: [
        fakeRxItem({ id: RX_ITEM_A }),
        fakeRxItem({ id: RX_ITEM_B }),
        fakeRxItem({ id: RX_ITEM_C }),
        fakeRxItem({ id: "rx-item-d" }),
        fakeRxItem({ id: "rx-item-e" }),
      ],
    });

    await handler.handle(fakeRecord());

    // Only the truly-dispensed line should hit FHIR.
    assertStrictEquals(calls.create.length, 1);
    const identifier = (calls.create[0].resource.identifier as Array<{ value: string }>);
    assertStrictEquals(identifier[0].value, ITEM_A);
    assertStrictEquals(calls.saveLink.length, 1);
  },
});

// ---------------------------------------------------------------------------
// Partial fulfilment — some dispensed, some unavailable
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Partial fulfilment — 2 dispensed + 1 unavailable -> 2 MDs (one per dispensed line)",
  async fn() {
    const a = fakeOrderItem({ id: ITEM_A, prescriptionItemId: RX_ITEM_A });
    const b = fakeOrderItem({
      id: ITEM_B,
      prescriptionItemId: RX_ITEM_B,
      dispensedMedicationCode: "CIS-67890",
      dispensedMedicationName: "Spasfon 80mg",
      quantity: 14,
    });
    const c = fakeOrderItem({
      id: ITEM_C,
      prescriptionItemId: RX_ITEM_C,
      status: "unavailable",
      quantity: 0,
    });

    const { handler, calls } = makeHandler({
      items: [a, b, c],
      rxItems: [
        fakeRxItem({ id: RX_ITEM_A }),
        fakeRxItem({
          id: RX_ITEM_B,
          medicationCode: "CIS-67890",
          medicationName: "Spasfon 80mg",
          unit: "tablet",
        }),
        fakeRxItem({ id: RX_ITEM_C }),
      ],
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(calls.create.length, 2);
    assertStrictEquals(calls.update.length, 0);
    assertStrictEquals(calls.saveLink.length, 2);
    // Each MD anchors on its OWN pharmacy_order_item.id.
    const ids = calls.saveLink.map((l) => l.mediloopResourceId).sort();
    assertEquals(ids, [ITEM_A, ITEM_B].sort());
  },
});

// ---------------------------------------------------------------------------
// Generic substitution
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Generic substitution — dispensedMedicationCode flows through to medicationCodeableConcept.coding[]",
  async fn() {
    const generic = fakeOrderItem({
      id: ITEM_A,
      prescriptionItemId: RX_ITEM_A,
      dispensedMedicationCode: "CIS-GENERIC-99",
      dispensedMedicationName: "Paracetamol Biogaran 500mg",
      isGenericSubstitution: true,
      quantity: 30,
    });
    const { handler, calls } = makeHandler({
      items: [generic],
      rxItems: [
        fakeRxItem({
          id: RX_ITEM_A,
          medicationCode: "CIS-12345",
          medicationCodeSystem: "CIP13",
        }),
      ],
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(calls.create.length, 1);
    const resource = calls.create[0].resource;
    const mcc = resource.medicationCodeableConcept as {
      text: string;
      coding?: Array<{ system: string; code: string; display?: string }>;
    };
    assertStrictEquals(mcc.text, "Paracetamol Biogaran 500mg");
    assert(mcc.coding, "expected coding[] to be populated for generic line");
    // System comes from the prescription item; code comes from the
    // ACTUAL DISPENSED line (i.e. the generic). That's correct: the
    // dispense records what was handed over, not what was prescribed.
    assertStrictEquals(mcc.coding![0].system, "CIP13");
    assertStrictEquals(mcc.coding![0].code, "CIS-GENERIC-99");
    assertStrictEquals(mcc.coding![0].display, "Paracetamol Biogaran 500mg");
  },
});

// ---------------------------------------------------------------------------
// Idempotency — existing fhir_resource_links row -> PUT not POST
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Idempotent retry — existing fhir_resource_links row -> PUT instead of POST (no duplicate FHIR resource)",
  async fn() {
    const { handler, calls } = makeHandler({
      items: [fakeOrderItem({ id: ITEM_A })],
      fhirIds: {
        medicationDispense: { [ITEM_A]: "fhir-md-existing-7" },
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(calls.create.length, 0);
    assertStrictEquals(calls.update.length, 1);
    assertStrictEquals(calls.update[0].id, "fhir-md-existing-7");
    // saveLink is still called — upsert keeps the link current.
    assertStrictEquals(calls.saveLink.length, 1);
    assertStrictEquals(calls.saveLink[0].fhirResourceId, "fhir-md-existing-7");
  },
});

Deno.test({
  ...testOpts,
  name:
    "Idempotent partial retry — mixed (1 already mirrored, 1 new) -> 1 PUT + 1 POST",
  async fn() {
    const { handler, calls } = makeHandler({
      items: [
        fakeOrderItem({ id: ITEM_A, prescriptionItemId: RX_ITEM_A }),
        fakeOrderItem({
          id: ITEM_B,
          prescriptionItemId: RX_ITEM_B,
          dispensedMedicationCode: "CIS-67890",
          dispensedMedicationName: "Spasfon 80mg",
          quantity: 14,
        }),
      ],
      rxItems: [
        fakeRxItem({ id: RX_ITEM_A }),
        fakeRxItem({ id: RX_ITEM_B }),
      ],
      fhirIds: {
        medicationDispense: { [ITEM_A]: "fhir-md-existing-A" },
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(calls.create.length, 1);
    assertStrictEquals(calls.update.length, 1);
    assertStrictEquals(calls.update[0].id, "fhir-md-existing-A");
    assertStrictEquals(calls.saveLink.length, 2);
  },
});

// ---------------------------------------------------------------------------
// Missing Patient mapping -> warn + return (whole event)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Missing Patient FHIR mapping -> warn + return (NO throw, NO mirror), whole event skipped",
  async fn() {
    const { handler, calls } = makeHandler({
      fhirIds: { patient: null },
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 0);
    assertStrictEquals(calls.update.length, 0);
    assertStrictEquals(calls.saveLink.length, 0);
    // We bail BEFORE looking up items.
    assertStrictEquals(calls.listItems.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Missing Pharmacy Organization mapping -> warn + return (whole event)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Missing Pharmacy Organization FHIR mapping -> warn + return (NO throw), whole event skipped",
  async fn() {
    const { handler, calls } = makeHandler({
      fhirIds: { organization: null },
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 0);
    assertStrictEquals(calls.update.length, 0);
    assertStrictEquals(calls.saveLink.length, 0);
    assertStrictEquals(calls.listItems.length, 0);
  },
});

// ---------------------------------------------------------------------------
// Missing MedicationRequest mapping -> emit MD without authorizingPrescription
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Missing MedicationRequest mapping -> emit MD WITHOUT authorizingPrescription (warn + continue)",
  async fn() {
    const { handler, calls } = makeHandler({
      fhirIds: { medicationRequest: null },
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 1);
    const resource = calls.create[0].resource;
    assertStrictEquals(
      "authorizingPrescription" in resource,
      false,
      "MD should NOT include authorizingPrescription when MR mapping missing",
    );
    // Patient + Organization performer ARE still present.
    assertEquals(
      (resource as { subject: { reference: string } }).subject.reference,
      "Patient/patient-fhir-1",
    );
    const performer = resource.performer as Array<{ actor: { reference: string } }>;
    assertStrictEquals(performer[0].actor.reference, "Organization/org-fhir-1");
  },
});

// ---------------------------------------------------------------------------
// Missing Practitioner mapping (chain breaks at various points)
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Missing Practitioner mapping (no membership_id on order) -> Organization-only performer",
  async fn() {
    const { handler, calls } = makeHandler({
      order: fakeOrder({
        assembledByMembershipId: null,
        lockedByMembershipId: null,
        createdByMembershipId: null,
      }),
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 1);
    const performer = calls.create[0].resource.performer as Array<{
      actor: { reference: string };
    }>;
    assertStrictEquals(
      performer.length,
      1,
      "no membership chain -> Organization-only performer",
    );
    assertStrictEquals(performer[0].actor.reference, "Organization/org-fhir-1");
  },
});

Deno.test({
  ...testOpts,
  name:
    "Missing Practitioner mapping (membership has no user_id; revoked row) -> Organization-only performer",
  async fn() {
    const { handler, calls } = makeHandler({
      membershipUserId: null,
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 1);
    const performer = calls.create[0].resource.performer as Array<{
      actor: { reference: string };
    }>;
    assertStrictEquals(performer.length, 1);
    assertStrictEquals(performer[0].actor.reference, "Organization/org-fhir-1");
  },
});

Deno.test({
  ...testOpts,
  name:
    "Missing Practitioner mapping (no fhir Practitioner row for user) -> Organization-only performer",
  async fn() {
    const { handler, calls } = makeHandler({
      fhirIds: { practitioner: null },
    });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 1);
    const performer = calls.create[0].resource.performer as Array<{
      actor: { reference: string };
    }>;
    assertStrictEquals(performer.length, 1);
    assertStrictEquals(performer[0].actor.reference, "Organization/org-fhir-1");
  },
});

// ---------------------------------------------------------------------------
// All-or-nothing on transport failure
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name:
    "Transport failure on the 2nd POST mid-event -> throws (outbox retries), even though 1st POST succeeded",
  async fn() {
    const { handler, calls } = makeHandler({
      items: [
        fakeOrderItem({ id: ITEM_A, prescriptionItemId: RX_ITEM_A }),
        fakeOrderItem({
          id: ITEM_B,
          prescriptionItemId: RX_ITEM_B,
          dispensedMedicationCode: "CIS-67890",
          dispensedMedicationName: "Spasfon 80mg",
          quantity: 14,
        }),
      ],
      rxItems: [
        fakeRxItem({ id: RX_ITEM_A }),
        fakeRxItem({ id: RX_ITEM_B }),
      ],
      createThrowsOnCall: {
        call: 2,
        error: new FhirClientError("HAPI 503 Service Unavailable", 503),
      },
    });

    await assertRejects(
      () => handler.handle(fakeRecord()),
      FhirClientError,
      "HAPI 503",
    );
    // First line successfully posted + linked BEFORE the throw.
    assertStrictEquals(calls.create.length, 2);
    assertStrictEquals(calls.saveLink.length, 1);
    assertStrictEquals(calls.saveLink[0].mediloopResourceId, ITEM_A);
  },
});

Deno.test({
  ...testOpts,
  name:
    "Non-retryable 4xx still throws -> outbox will dead-letter after retry budget",
  async fn() {
    const { handler } = makeHandler({
      createThrowsOnCall: {
        call: 1,
        error: new FhirClientError("malformed resource", 400),
      },
    });
    await assertRejects(
      () => handler.handle(fakeRecord()),
      FhirClientError,
      "malformed resource",
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "Retry of the previously-failed event after fix -> already-mirrored line takes PUT path; remaining line takes POST",
  async fn() {
    // Simulate the SECOND delivery after the operator fixed HAPI.
    // The first line was already mirrored (its fhir_resource_links
    // row exists from the first attempt). The second line was not.
    const { handler, calls } = makeHandler({
      items: [
        fakeOrderItem({ id: ITEM_A, prescriptionItemId: RX_ITEM_A }),
        fakeOrderItem({
          id: ITEM_B,
          prescriptionItemId: RX_ITEM_B,
          dispensedMedicationCode: "CIS-67890",
          dispensedMedicationName: "Spasfon 80mg",
          quantity: 14,
        }),
      ],
      rxItems: [
        fakeRxItem({ id: RX_ITEM_A }),
        fakeRxItem({ id: RX_ITEM_B }),
      ],
      fhirIds: {
        medicationDispense: { [ITEM_A]: "fhir-md-existing-A" },
      },
    });

    await handler.handle(fakeRecord());

    assertStrictEquals(calls.update.length, 1, "first line -> PUT");
    assertStrictEquals(calls.update[0].id, "fhir-md-existing-A");
    assertStrictEquals(calls.create.length, 1, "second line -> POST");
    assertStrictEquals(calls.saveLink.length, 2);
  },
});

// ---------------------------------------------------------------------------
// Sanity — empty items array
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "Order with no items -> no FHIR calls, no link writes, no throw",
  async fn() {
    const { handler, calls } = makeHandler({ items: [] });
    await handler.handle(fakeRecord());
    assertStrictEquals(calls.create.length, 0);
    assertStrictEquals(calls.update.length, 0);
    assertStrictEquals(calls.saveLink.length, 0);
  },
});
