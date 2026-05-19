import type { SecuredPrescriptionArtifact } from "../types/securedPrescription.ts";
import type { PublicVerificationResult } from "../types/securedPrescription.ts";

export type SecuredArtifactLifecycleStatus = PublicVerificationResult;

export function isSupersededArtifact(
  artifact: SecuredPrescriptionArtifact,
): boolean {
  const meta = artifact.metadata ?? {};
  return typeof meta.supersededByArtifactId === "string" &&
    meta.supersededByArtifactId.length > 0;
}

export function resolveArtifactLifecycleStatus(
  artifact: SecuredPrescriptionArtifact,
  nowMs: number = Date.now(),
): SecuredArtifactLifecycleStatus {
  if (artifact.revokedAt) {
    return isSupersededArtifact(artifact) ? "superseded" : "revoked";
  }
  if (artifact.expiresAt && Date.parse(artifact.expiresAt) < nowMs) {
    return "expired";
  }
  return "valid";
}

export function findLatestActiveCanonical(
  artifacts: SecuredPrescriptionArtifact[],
): SecuredPrescriptionArtifact | null {
  const canonicals = artifacts
    .filter((a) => a.artifactType === "canonical_payload")
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  for (const a of canonicals) {
    const status = resolveArtifactLifecycleStatus(a);
    if (status === "valid") return a;
  }
  return canonicals[0] ?? null;
}
