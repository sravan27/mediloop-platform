import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { toPatientVisibleRefillRequest } from "../../../backend/modules/prescriptions/adapters/refillRequestPatientWire.ts";
import type { RefillRequest } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test(
  "toPatientVisibleRefillRequest — omits internal review_note",
  testOpts,
  () => {
    const full: RefillRequest = {
      id: "req-1",
      recurringPlanId: "plan-1",
      prescriptionItemId: "item-1",
      patientId: "pat-1",
      triggeredBy: "patient",
      status: "pending_doctor_approval",
      pharmacyTenantId: null,
      resultingOrderId: null,
      doctorDecisionUserId: null,
      doctorDecisionAt: null,
      doctorRejectionReason: null,
      securedArtifactId: null,
      reviewStatus: "follow_up_requested",
      reviewNote: "Internal: call patient about labs",
      reviewedByUserId: "doc-1",
      reviewedByMembershipId: "mem-1",
      reviewedAt: "2026-05-15T10:00:00.000Z",
      followUpRequestedAt: "2026-05-15T10:00:00.000Z",
      manualReviewRequiredAt: null,
      createdAt: "2026-05-14T00:00:00.000Z",
      updatedAt: "2026-05-14T00:00:00.000Z",
    };
    const wire = toPatientVisibleRefillRequest(full);
    assertEquals(wire.reviewStatus, "follow_up_requested");
    assertEquals(
      "reviewNote" in wire,
      false,
    );
    assertEquals(
      "reviewedByUserId" in wire,
      false,
    );
  },
);
