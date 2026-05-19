/**
 * Mediloop secured prescription (Level 2) — feature flags & copy.
 */

export type PrescriptionSecurityLevel =
  | "internal"
  | "mediloop_secured"
  | "official_national";

export type OfficialSubmissionStatus =
  | "not_applicable"
  | "pending"
  | "submitted"
  | "accepted"
  | "rejected"
  | "unavailable";

function readEnv(name: string): boolean {
  try {
    const raw = (import.meta as ImportMeta & { env?: Record<string, string> })
      .env?.[name];
    return raw === "true" || raw === "1";
  } catch {
    return false;
  }
}

export function isFranceOfficialPrescriptionEnabled(): boolean {
  return readEnv("VITE_FRANCE_OFFICIAL_PRESCRIPTION_ENABLED");
}

export function isLuxembourgOfficialPrescriptionEnabled(): boolean {
  return readEnv("VITE_LUXEMBOURG_OFFICIAL_PRESCRIPTION_ENABLED");
}

export type SecuredArtifactStatus =
  | "valid"
  | "revoked"
  | "superseded"
  | "expired"
  | "not_found";

export function securedArtifactStatusLabel(status: SecuredArtifactStatus): string {
  switch (status) {
    case "valid":
      return "Valid";
    case "revoked":
      return "Revoked";
    case "superseded":
      return "Superseded";
    case "expired":
      return "Expired";
    case "not_found":
      return "Not found";
    default:
      return status;
  }
}

export function officialSubmissionStatusLabel(
  status: OfficialSubmissionStatus | undefined,
  jurisdiction: string | undefined,
): string {
  if (status === "unavailable") {
    if (jurisdiction === "FR") {
      return "Official CPAM/CNAM submission is not enabled yet.";
    }
    if (jurisdiction === "LU") {
      return "Official CNS/DSP submission is not enabled yet.";
    }
    return "Official national submission is not enabled yet.";
  }
  if (status === "not_applicable") {
    return "Official national submission does not apply.";
  }
  return status?.replace(/_/g, " ") ?? "—";
}
