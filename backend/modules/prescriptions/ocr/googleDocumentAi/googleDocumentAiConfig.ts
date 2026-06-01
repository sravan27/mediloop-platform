export function isPrescriptionOcrHandwritingFallbackEnabled(): boolean {
  const raw = (Deno.env.get("PRESCRIPTION_OCR_ENABLE_HANDWRITING_FALLBACK") ?? "")
    .trim()
    .toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export function getGoogleCloudProjectId(): string | null {
  const project = (Deno.env.get("GOOGLE_CLOUD_PROJECT") ?? "").trim();
  return project.length > 0 ? project : null;
}

export function getDocumentAiProcessorId(): string | null {
  const processorId = (Deno.env.get("DOCUMENT_AI_PROCESSOR_ID") ?? "").trim();
  return processorId.length > 0 ? processorId : null;
}

export function getDocumentAiLocation(): string {
  return (Deno.env.get("DOCUMENT_AI_LOCATION") ?? "eu").trim() || "eu";
}

export function isDocumentAiConfigured(): boolean {
  return Boolean(getGoogleCloudProjectId() && getDocumentAiProcessorId());
}
