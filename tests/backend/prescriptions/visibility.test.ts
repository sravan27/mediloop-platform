/**
 * Unit tests for `backend/modules/prescriptions/services/visibility.ts`.
 *
 * Pure-function module → tests are fully synchronous and don't need a DB.
 * Covers:
 *   - buildScopeForActor() for each role
 *   - isVisibleToActor() across role × status × signed_at combinations
 *   - cursor encode/decode round-trips, including malformed inputs
 */

import {
  assertEquals,
  assertThrows,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildScopeForActor,
  decodeListCursor,
  encodeListCursor,
  isPatientVisibleStatus,
  isVisibleToActor,
} from "../../../backend/modules/prescriptions/services/visibility.ts";
import type { PrescriptionActor } from "../../../backend/modules/prescriptions/services/prescriptionService.ts";
import type {
  Prescription,
  PrescriptionStatus,
} from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function actor(overrides: Partial<PrescriptionActor> = {}): PrescriptionActor {
  return {
    userId: "user-1",
    role: "doctor",
    tenantId: "tenant-1",
    membershipId: "membership-1",
    ...overrides,
  };
}

function rx(overrides: Partial<Prescription> = {}): Prescription {
  return {
    id: "rx-1",
    countryCode: "FR",
    patientId: "patient-1",
    animalId: null,
    prescriberUserId: "doctor-1",
    professionalTenantId: "tenant-1",
    createdByMembershipId: "membership-1",
    prescriberType: "doctor",
    prescriptionType: "normal",
    recurrenceType: "one_off",
    status: "draft",
    secureControlStatus: "not_secure",
    officialSystemStatus: "not_submitted",
    prescriptionSecurityLevel: "internal",
    jurisdiction: "FR",
    officialSubmissionStatus: "unavailable",
    clinicalContext: null,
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
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "scope — doctor → prescriber tenant scope",
  fn() {
    const scope = buildScopeForActor(actor({ role: "doctor" }));
    assertEquals(scope, { kind: "prescriber", tenantId: "tenant-1" });
  },
});

Deno.test({
  ...testOpts,
  name: "scope — veterinarian → prescriber tenant scope (same as doctor)",
  fn() {
    const scope = buildScopeForActor(actor({ role: "veterinarian" }));
    assertEquals(scope, { kind: "prescriber", tenantId: "tenant-1" });
  },
});

Deno.test({
  ...testOpts,
  name: "scope — dentist + midwife → prescriber tenant scope",
  fn() {
    assertEquals(buildScopeForActor(actor({ role: "dentist" })).kind, "prescriber");
    assertEquals(buildScopeForActor(actor({ role: "midwife" })).kind, "prescriber");
  },
});

Deno.test({
  ...testOpts,
  name: "scope — patient → patient scope keyed on userId",
  fn() {
    const scope = buildScopeForActor(actor({ role: "patient", userId: "p-1" }));
    assertEquals(scope, { kind: "patient", userId: "p-1" });
  },
});

Deno.test({
  ...testOpts,
  name:
    "scope — prescriber role with no active tenant → forbidden (missing_active_tenant)",
  fn() {
    const scope = buildScopeForActor(actor({ tenantId: "" }));
    assertEquals(scope, {
      kind: "forbidden",
      reason: "missing_active_tenant",
    });
  },
});

Deno.test({
  ...testOpts,
  name:
    "scope — pharmacist / admin / unknown → forbidden (role_cannot_read_prescriptions)",
  fn() {
    for (const role of ["pharmacist", "admin", "operator", ""]) {
      const scope = buildScopeForActor(actor({ role }));
      assertEquals(scope.kind, "forbidden");
      if (scope.kind === "forbidden") {
        const reason = role === ""
          ? "role_cannot_read_prescriptions"
          : "role_cannot_read_prescriptions";
        assertEquals(scope.reason, reason);
      }
    }
  },
});

Deno.test({
  ...testOpts,
  name: "scope — missing userId → forbidden (missing_actor)",
  fn() {
    const scope = buildScopeForActor(actor({ userId: "" }));
    assertEquals(scope, { kind: "forbidden", reason: "missing_actor" });
  },
});

// ---------------------------------------------------------------------------
// isVisibleToActor
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "row-visibility — doctor sees own-tenant prescription regardless of status",
  fn() {
    for (
      const status of [
        "draft",
        "clinically_validated",
        "signed",
        "cancelled",
      ] as PrescriptionStatus[]
    ) {
      assertEquals(
        isVisibleToActor(
          rx({ status, professionalTenantId: "tenant-1" }),
          actor({ role: "doctor", tenantId: "tenant-1" }),
        ),
        true,
        `expected visible for status ${status}`,
      );
    }
  },
});

Deno.test({
  ...testOpts,
  name: "row-visibility — doctor cannot see other-tenant prescription",
  fn() {
    assertEquals(
      isVisibleToActor(
        rx({ professionalTenantId: "tenant-OTHER" }),
        actor({ role: "doctor", tenantId: "tenant-1" }),
      ),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "row-visibility — patient cannot see drafts or clinically_validated",
  fn() {
    for (const status of ["draft", "clinically_validated"] as PrescriptionStatus[]) {
      assertEquals(
        isVisibleToActor(
          rx({ status, patientId: "patient-1" }),
          actor({ role: "patient", userId: "patient-1" }),
        ),
        false,
        `expected hidden for status ${status}`,
      );
    }
  },
});

Deno.test({
  ...testOpts,
  name: "row-visibility — patient sees signed/sent/fulfilled etc",
  fn() {
    for (
      const status of [
        "signed",
        "official_submission_pending",
        "officially_submitted",
        "official_submission_failed",
        "sent_to_patient",
        "sent_to_pharmacy",
        "partially_fulfilled",
        "fulfilled",
        "expired",
      ] as PrescriptionStatus[]
    ) {
      assertEquals(
        isVisibleToActor(
          rx({ status, patientId: "patient-1" }),
          actor({ role: "patient", userId: "patient-1" }),
        ),
        true,
        `expected visible for status ${status}`,
      );
    }
  },
});

Deno.test({
  ...testOpts,
  name:
    "row-visibility — patient sees cancelled IF signed_at is set (cancelled-after-signed)",
  fn() {
    assertEquals(
      isVisibleToActor(
        rx({
          status: "cancelled",
          signedAt: "2026-05-12T00:00:00.000Z",
          patientId: "patient-1",
        }),
        actor({ role: "patient", userId: "patient-1" }),
      ),
      true,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "row-visibility — patient does NOT see cancelled-from-draft (signed_at is null)",
  fn() {
    assertEquals(
      isVisibleToActor(
        rx({
          status: "cancelled",
          signedAt: null,
          patientId: "patient-1",
        }),
        actor({ role: "patient", userId: "patient-1" }),
      ),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "row-visibility — patient cannot see another patient's prescription",
  fn() {
    assertEquals(
      isVisibleToActor(
        rx({ status: "signed", patientId: "patient-OTHER" }),
        actor({ role: "patient", userId: "patient-1" }),
      ),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name:
    "isPatientVisibleStatus — independently verifies the status table (no role inputs)",
  fn() {
    assertEquals(isPatientVisibleStatus(rx({ status: "draft" })), false);
    assertEquals(
      isPatientVisibleStatus(rx({ status: "clinically_validated" })),
      false,
    );
    assertEquals(isPatientVisibleStatus(rx({ status: "signed" })), true);
    assertEquals(isPatientVisibleStatus(rx({ status: "fulfilled" })), true);
    assertEquals(
      isPatientVisibleStatus(rx({ status: "cancelled", signedAt: null })),
      false,
    );
    assertEquals(
      isPatientVisibleStatus(
        rx({ status: "cancelled", signedAt: "2026-01-01T00:00:00Z" }),
      ),
      true,
    );
  },
});

// ---------------------------------------------------------------------------
// Cursor encode / decode
// ---------------------------------------------------------------------------

Deno.test({
  ...testOpts,
  name: "cursor — round-trip preserves (createdAt, id)",
  fn() {
    const row = { createdAt: "2026-05-13T12:34:56.789Z", id: "abc-123" };
    const encoded = encodeListCursor(row);
    assertEquals(typeof encoded, "string");
    const decoded = decodeListCursor(encoded);
    assertEquals(decoded, row);
  },
});

Deno.test({
  ...testOpts,
  name: "cursor — null/empty input decodes to null (no throw)",
  fn() {
    assertEquals(decodeListCursor(null), null);
    assertEquals(decodeListCursor(undefined), null);
    assertEquals(decodeListCursor(""), null);
  },
});

Deno.test({
  ...testOpts,
  name: "cursor — null row encodes to null",
  fn() {
    assertEquals(encodeListCursor(null), null);
  },
});

Deno.test({
  ...testOpts,
  name: "cursor — malformed base64 throws invalid_cursor",
  fn() {
    assertThrows(
      () => decodeListCursor("not.a.valid.base64!"),
      Error,
      "invalid_cursor",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "cursor — well-formed base64 but wrong JSON shape throws invalid_cursor",
  fn() {
    const bogus = btoa(JSON.stringify({ wrong: "shape" }))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    assertThrows(
      () => decodeListCursor(bogus),
      Error,
      "invalid_cursor",
    );
  },
});

Deno.test({
  ...testOpts,
  name: "cursor — invalid timestamp throws invalid_cursor",
  fn() {
    const bogus = btoa(JSON.stringify({ c: "definitely-not-a-date", i: "abc" }))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    assertThrows(
      () => decodeListCursor(bogus),
      Error,
      "invalid_cursor",
    );
  },
});
