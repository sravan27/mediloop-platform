import { describe, expect, it } from "vitest";
import { resolvePrescriptionJurisdiction } from "./resolvePrescriptionJurisdiction";
import type { DoctorPatientLookupRow } from "@/services/doctorPatientsApi";

const basePatient = (
  overrides: Partial<DoctorPatientLookupRow>,
): DoctorPatientLookupRow => ({
  id: "p-1",
  fullName: "Jane Doe",
  dateOfBirth: null,
  ageYears: null,
  patientReference: null,
  email: null,
  healthcareCountryCode: null,
  addressCountryCode: null,
  lastPrescriptionCountryCode: null,
  ...overrides,
});

describe("resolvePrescriptionJurisdiction", () => {
  it("prefers patient healthcare (CNS) over address", () => {
    const r = resolvePrescriptionJurisdiction(
      basePatient({
        healthcareCountryCode: "LU",
        addressCountryCode: "FR",
      }),
      { tenantCountryCode: "FR" },
    );
    expect(r.countryCode).toBe("LU");
    expect(r.source).toBe("patient_healthcare");
  });

  it("uses patient address when no healthcare hint", () => {
    const r = resolvePrescriptionJurisdiction(
      basePatient({ addressCountryCode: "FR" }),
      null,
    );
    expect(r.countryCode).toBe("FR");
    expect(r.source).toBe("patient_address");
  });

  it("falls back to tenant then last prescription", () => {
    const r = resolvePrescriptionJurisdiction(
      basePatient({ lastPrescriptionCountryCode: "LU" }),
      { tenantCountryCode: "FR" },
    );
    expect(r.countryCode).toBe("FR");
    expect(r.source).toBe("doctor_tenant");
  });
});
