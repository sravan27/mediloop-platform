import type { DoctorPatientLookupRow } from "@/services/doctorPatientsApi";
import {
  getAppDefaultPrescriptionCountry,
  normalizePrescriptionCountryCode,
  PRESCRIPTION_COUNTRY_OPTIONS,
  type PrescriptionCountryCode,
} from "@/lib/prescriptions/prescriptionCountryCodes";

export type PrescriptionJurisdictionSource =
  | "patient_healthcare"
  | "patient_address"
  | "patient_last_prescription"
  | "doctor_tenant"
  | "doctor_profile"
  | "app_default"
  | "manual";

export interface PrescriptionJurisdictionContext {
  tenantCountryCode?: PrescriptionCountryCode | null;
  doctorCity?: string | null;
  pharmacyCountryCode?: PrescriptionCountryCode | null;
}

export interface ResolvedPrescriptionJurisdiction {
  countryCode: PrescriptionCountryCode;
  source: PrescriptionJurisdictionSource;
  sourceLabel: string;
}

const SOURCE_LABELS: Record<PrescriptionJurisdictionSource, string> = {
  patient_healthcare: "patient healthcare registration (CNS)",
  patient_address: "patient default address",
  patient_last_prescription: "patient's last prescription in this practice",
  doctor_tenant: "practice workspace location",
  doctor_profile: "prescriber profile location",
  app_default: "Mediloop default for this environment",
  manual: "manually selected by prescriber",
};

export function jurisdictionSourceLabel(
  source: PrescriptionJurisdictionSource,
): string {
  return SOURCE_LABELS[source];
}

export function countryLabel(code: PrescriptionCountryCode): string {
  return (
    PRESCRIPTION_COUNTRY_OPTIONS.find((o) => o.value === code)?.label ?? code
  );
}

/**
 * Resolve default prescription country/jurisdiction for a new draft.
 * Priority matches product guidance: patient healthcare → address → tenant →
 * last Rx → doctor profile → pharmacy → app default.
 */
export function resolvePrescriptionJurisdiction(
  patient: DoctorPatientLookupRow | null,
  workspace: PrescriptionJurisdictionContext | null,
): ResolvedPrescriptionJurisdiction {
  const appDefault = getAppDefaultPrescriptionCountry();

  if (patient) {
    const healthcare = normalizePrescriptionCountryCode(
      patient.healthcareCountryCode,
    );
    if (healthcare) {
      return {
        countryCode: healthcare,
        source: "patient_healthcare",
        sourceLabel: jurisdictionSourceLabel("patient_healthcare"),
      };
    }

    const address = normalizePrescriptionCountryCode(patient.addressCountryCode);
    if (address) {
      return {
        countryCode: address,
        source: "patient_address",
        sourceLabel: jurisdictionSourceLabel("patient_address"),
      };
    }
  }

  const tenant = normalizePrescriptionCountryCode(
    workspace?.tenantCountryCode ?? null,
  );
  if (tenant) {
    return {
      countryCode: tenant,
      source: "doctor_tenant",
      sourceLabel: jurisdictionSourceLabel("doctor_tenant"),
    };
  }

  if (patient) {
    const lastRx = normalizePrescriptionCountryCode(
      patient.lastPrescriptionCountryCode,
    );
    if (lastRx) {
      return {
        countryCode: lastRx,
        source: "patient_last_prescription",
        sourceLabel: jurisdictionSourceLabel("patient_last_prescription"),
      };
    }
  }

  const doctorCity = inferCountryFromCity(workspace?.doctorCity);
  if (doctorCity) {
    return {
      countryCode: doctorCity,
      source: "doctor_profile",
      sourceLabel: jurisdictionSourceLabel("doctor_profile"),
    };
  }

  const pharmacy = normalizePrescriptionCountryCode(
    workspace?.pharmacyCountryCode ?? null,
  );
  if (pharmacy) {
    return {
      countryCode: pharmacy,
      source: "app_default",
      sourceLabel: "selected pharmacy location",
    };
  }

  return {
    countryCode: appDefault,
    source: "app_default",
    sourceLabel: jurisdictionSourceLabel("app_default"),
  };
}

function inferCountryFromCity(
  city: string | null | undefined,
): PrescriptionCountryCode | null {
  const c = (city ?? "").trim().toLowerCase();
  if (!c) return null;
  if (c.includes("luxembourg") || c === "lux") return "LU";
  if (
    c.includes("paris") ||
    c.includes("lyon") ||
    c.includes("marseille") ||
    c.includes("france")
  ) {
    return "FR";
  }
  return null;
}
