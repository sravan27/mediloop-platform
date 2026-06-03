/**
 * OCR failures may contain provider payloads (API keys hints, billing URLs,
 * project ids). Never forward those strings to patient / pharmacy / doctor UIs.
 */

const SAFE_OCR_ERROR_LABELS: Readonly<Record<string, string>> = {
  patient_opted_out_third_party_ocr:
    "Automatic reading was skipped based on your privacy settings.",
};

export function classifyOcrFailure(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes("billing_disabled") ||
    lower.includes("billing to be enabled")
  ) {
    return "provider_billing_disabled";
  }
  if (lower.includes("403") || lower.includes("permission_denied")) {
    return "provider_permission_denied";
  }
  if (lower.includes("401") || lower.includes("unauthorized")) {
    return "provider_unauthorized";
  }
  if (lower.includes("429") || lower.includes("quota")) {
    return "provider_rate_limited";
  }
  if (
    lower.includes("credentials missing") ||
    lower.includes("api key") ||
    lower.includes("not configured")
  ) {
    return "provider_not_configured";
  }
  return "provider_error";
}

/** Map stored OCR error codes to optional patient-safe copy; hide everything else. */
export function ocrErrorMessageForClient(stored: string | null): string | null {
  if (!stored) return null;
  return SAFE_OCR_ERROR_LABELS[stored] ?? null;
}

export function logOcrFailure(documentId: string, err: unknown): void {
  console.error(
    `[prescription-ocr] document=${documentId} failed:`,
    err instanceof Error ? err.stack ?? err.message : err,
  );
}

export function sanitizeOcrTrustEventMetadata(
  eventType: string,
  metadata: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!metadata) return null;
  if (eventType !== "PRESCRIPTION_DOCUMENT_OCR_FAILED") {
    return metadata;
  }
  const { error: _rawError, ...rest } = metadata;
  return Object.keys(rest).length > 0 ? rest : null;
}
