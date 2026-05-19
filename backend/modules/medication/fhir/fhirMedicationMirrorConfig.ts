import { loadFhirConfig } from "../../fhir/fhir.config.ts";

/** Platform catalog mirror — off by default until ops enables bulk import sync. */
export function isMedicationFhirMirrorEnabled(): boolean {
  return Deno.env.get("MEDICATION_FHIR_MIRROR_ENABLED") === "true";
}

export function isMedicationFhirMirrorActive(): boolean {
  return loadFhirConfig().enabled && isMedicationFhirMirrorEnabled();
}
