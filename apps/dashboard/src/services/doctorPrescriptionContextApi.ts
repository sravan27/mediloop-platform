import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";
import type { PrescriptionCountryCode } from "@/lib/prescriptions/prescriptionCountryCodes";

export interface DoctorPrescriptionJurisdictionContext {
  tenantCountryCode: PrescriptionCountryCode | null;
  doctorCity: string | null;
  visitAddressLine: string | null;
  appDefaultCountryCode: PrescriptionCountryCode;
}

export async function fetchDoctorPrescriptionJurisdictionContext(): Promise<
  DoctorPrescriptionJurisdictionContext
> {
  const res = await fetch(
    `${MEDILOOP_API_BASE}/api/doctor/prescription-jurisdiction-context`,
    {
      method: "GET",
      headers: buildAuthHeaders({ "Content-Type": "application/json" }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as
    & DoctorPrescriptionJurisdictionContext
    & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || res.statusText);
  }
  return data;
}
