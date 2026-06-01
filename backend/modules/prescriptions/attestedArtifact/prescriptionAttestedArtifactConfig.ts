export function isPrescriptionAttestedArtifactEnabled(
  env: { get: (key: string) => string | undefined } = Deno.env,
): boolean {
  const raw = env.get("PRESCRIPTION_ATTESTED_ARTIFACT_ENABLED");
  return raw === "1" || raw?.toLowerCase() === "true";
}

/** Server PDF upload to R2 (H5). Requires artifact builder enabled + R2 configured. */
export function isPrescriptionAttestedArtifactPdfEnabled(
  env: { get: (key: string) => string | undefined } = Deno.env,
): boolean {
  if (!isPrescriptionAttestedArtifactEnabled(env)) return false;
  const raw = env.get("PRESCRIPTION_ATTESTED_ARTIFACT_PDF_ENABLED");
  if (raw === "0" || raw?.toLowerCase() === "false") return false;
  return raw === "1" || raw?.toLowerCase() === "true";
}
