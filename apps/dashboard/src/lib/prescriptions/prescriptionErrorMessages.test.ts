/* @vitest-environment node */
/**
 * Frontend PR 4 — guard tests for the error-code → user-message map.
 *
 * The whole point of this module is to keep the user-facing surface
 * safe and bounded. These tests assert:
 *   1. Known codes map to short, supportive sentences.
 *   2. Field-scoped codes land on the right form field.
 *   3. Unknown / null codes never leak the raw `Error.message` —
 *      they fall back to a generic line.
 *   4. The generated `fieldErrors` map shape is stable for all
 *      mapped fields (so callers can index without `?`).
 */
import { describe, expect, it } from "vitest";

import {
  fieldErrorsFromApiError,
  fieldForCode,
  messageForCode,
  pageErrorMessage,
} from "./prescriptionErrorMessages";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

describe("messageForCode", () => {
  it.each([
    ["vet_requires_animal", /animal/i],
    ["non_vet_with_animal", /veterinarian/i],
    ["invalid_prescription_type", /type/i],
    ["invalid_recurrence_type", /recur/i],
    ["invalid_prescribed_quantity", /quantity/i],
    ["prescription_not_editable", /past the draft/i],
    ["missing_active_context", /workspace/i],
    ["tenant_mismatch", /workspace/i],
    ["not_prescriber", /originating prescriber/i],
    ["missing_consumption_inputs", /adherence/i],
  ])("maps %s to a supportive sentence", (code, re) => {
    expect(messageForCode(code)).toMatch(re);
  });

  it("falls back to a generic line for unknown codes", () => {
    expect(messageForCode("future_unknown_code")).toMatch(/went wrong/i);
  });

  it("falls back to a generic line for null/undefined codes", () => {
    expect(messageForCode(null)).toMatch(/went wrong/i);
    expect(messageForCode(undefined)).toMatch(/went wrong/i);
  });

  it("never returns an empty string", () => {
    for (
      const code of [
        "role_cannot_prescribe",
        "invalid_country_code",
        "invalid_patient_id",
        "invalid_animal_id",
        "vet_requires_animal",
        "non_vet_with_animal",
        "invalid_prescription_type",
        "invalid_recurrence_type",
        "invalid_clinical_context",
        "invalid_cancellation_reason",
        "invalid_expires_at",
        "invalid_prescription_id",
        "prescription_not_found",
        "prescription_not_editable",
        "invalid_status_transition",
        "concurrent_status_change",
        "missing_actor",
        "missing_active_context",
        "tenant_mismatch",
        "not_prescriber",
        "invalid_body",
        "invalid_json",
        "invalid_medication_code",
        "invalid_medication_code_system",
        "invalid_medication_name",
        "invalid_prescribed_quantity",
        "invalid_unit",
        "missing_consumption_inputs",
      ]
    ) {
      expect(messageForCode(code).length).toBeGreaterThan(0);
    }
  });
});

describe("fieldForCode", () => {
  it("returns _form for lifecycle / auth codes", () => {
    expect(fieldForCode("prescription_not_editable")).toBe("_form");
    expect(fieldForCode("tenant_mismatch")).toBe("_form");
    expect(fieldForCode("not_prescriber")).toBe("_form");
    expect(fieldForCode("missing_active_context")).toBe("_form");
  });

  it("routes vet/animal codes to the animalId field", () => {
    expect(fieldForCode("vet_requires_animal")).toBe("animalId");
    expect(fieldForCode("non_vet_with_animal")).toBe("animalId");
    expect(fieldForCode("invalid_animal_id")).toBe("animalId");
  });

  it("routes add-item codes to the right item field", () => {
    expect(fieldForCode("invalid_medication_code")).toBe("medicationCode");
    expect(fieldForCode("invalid_medication_name")).toBe("medicationName");
    expect(fieldForCode("invalid_prescribed_quantity")).toBe(
      "prescribedQuantity",
    );
    expect(fieldForCode("invalid_unit")).toBe("unit");
  });

  it("returns _form for unknown codes", () => {
    expect(fieldForCode("totally_unknown")).toBe("_form");
    expect(fieldForCode(null)).toBe("_form");
  });
});

describe("fieldErrorsFromApiError", () => {
  it("maps a PrescriptionsApiError to its correct field slot", () => {
    const err = new PrescriptionsApiError(
      400,
      "vet_requires_animal",
      "Veterinary prescriptions require an animal.",
    );
    const out = fieldErrorsFromApiError(err);
    expect(out.animalId).toMatch(/animal/i);
    expect(out._form).toBeUndefined();
    expect(out.countryCode).toBeUndefined();
  });

  it("places lifecycle errors under _form", () => {
    const err = new PrescriptionsApiError(
      409,
      "prescription_not_editable",
      "Prescription is in status signed and cannot be edited.",
    );
    const out = fieldErrorsFromApiError(err);
    expect(out._form).toMatch(/past the draft/i);
    expect(out.animalId).toBeUndefined();
  });

  it("maps non-PrescriptionsApiError to a generic _form message", () => {
    const out = fieldErrorsFromApiError(new Error("kaboom"));
    expect(out._form).toMatch(/went wrong/i);
    expect(out._form).not.toMatch(/kaboom/i);
  });

  it("never echoes the raw backend error string", () => {
    const err = new PrescriptionsApiError(
      500,
      "request_failed",
      "Internal server error: connection refused to neon-prod-12.internal",
    );
    const out = fieldErrorsFromApiError(err);
    expect(out._form).not.toMatch(/neon-prod-12/);
    expect(out._form).toMatch(/went wrong/i);
  });
});

describe("pageErrorMessage", () => {
  it("uses the mapped message for known codes", () => {
    const err = new PrescriptionsApiError(
      403,
      "not_prescriber",
      "Only the originating prescriber may edit a draft prescription.",
    );
    expect(pageErrorMessage(err)).toMatch(/originating prescriber/i);
  });

  it("never echoes random errors", () => {
    expect(pageErrorMessage(new Error("internal: sql state 23505"))).not
      .toMatch(/sql state/);
  });
});
