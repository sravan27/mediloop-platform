export function isPrescriptionAttestedArtifactEnabled(
  env: { get: (key: string) => string | undefined } = Deno.env,
): boolean {
  const raw = env.get("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
  return raw === "1" || raw?.toLowerCase() === "true";
}
