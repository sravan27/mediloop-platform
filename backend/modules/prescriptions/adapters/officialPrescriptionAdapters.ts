/**
 * National ePrescription adapter scaffolding — no live CPAM/CNS calls in PR 1.
 */

import type { Jurisdiction, OfficialSubmissionStatus } from "../types/statuses.ts";
import type { Prescription } from "../types/prescription.ts";

export interface OfficialSubmissionContext {
  prescription: Prescription;
  jurisdiction: Jurisdiction;
}

export interface OfficialSubmissionAdapterResult {
  status: OfficialSubmissionStatus;
  externalReference: string | null;
  message: string;
}

export interface FranceOfficialPrescriptionAdapter {
  readonly jurisdiction: "FR";
  isEnabled(): boolean;
  submit(
    ctx: OfficialSubmissionContext,
  ): Promise<OfficialSubmissionAdapterResult>;
}

export interface LuxembourgOfficialPrescriptionAdapter {
  readonly jurisdiction: "LU";
  isEnabled(): boolean;
  submit(
    ctx: OfficialSubmissionContext,
  ): Promise<OfficialSubmissionAdapterResult>;
}

function readFlag(name: string): boolean {
  const v = (Deno.env.get(name) ?? "").toLowerCase();
  return v === "1" || v === "true";
}

export class DisabledFranceOfficialPrescriptionAdapter
  implements FranceOfficialPrescriptionAdapter {
  readonly jurisdiction = "FR" as const;

  isEnabled(): boolean {
    return readFlag("FRANCE_OFFICIAL_PRESCRIPTION_ENABLED");
  }

  async submit(): Promise<OfficialSubmissionAdapterResult> {
    return {
      status: "unavailable",
      externalReference: null,
      message: "Official France CPAM/CNAM submission is not enabled yet.",
    };
  }
}

export class DisabledLuxembourgOfficialPrescriptionAdapter
  implements LuxembourgOfficialPrescriptionAdapter {
  readonly jurisdiction = "LU" as const;

  isEnabled(): boolean {
    return readFlag("LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED");
  }

  async submit(): Promise<OfficialSubmissionAdapterResult> {
    return {
      status: "unavailable",
      externalReference: null,
      message: "Official Luxembourg CNS/DSP submission is not enabled yet.",
    };
  }
}

export const franceOfficialPrescriptionAdapter =
  new DisabledFranceOfficialPrescriptionAdapter();
export const luxembourgOfficialPrescriptionAdapter =
  new DisabledLuxembourgOfficialPrescriptionAdapter();

export function resolveOfficialSubmissionStatusForJurisdiction(
  jurisdiction: Jurisdiction,
): OfficialSubmissionStatus {
  if (jurisdiction === "FR") {
    return franceOfficialPrescriptionAdapter.isEnabled()
      ? "not_applicable"
      : "unavailable";
  }
  if (jurisdiction === "LU") {
    return luxembourgOfficialPrescriptionAdapter.isEnabled()
      ? "not_applicable"
      : "unavailable";
  }
  return "not_applicable";
}
