import { r2PresignedGetUrl } from "../../../shared/services/r2StorageService.ts";

export type PrescriptionOcrExtraction = {
  rawText: string | null;
  extractedDoctorName: string | null;
  extractedDoctorEmail: string | null;
  extractedRpps: string | null;
  extractedPatientName: string | null;
  confidence: Record<string, number> | null;
};

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const RPPS_RE = /\b(?:RPPS|ADELI)\s*[:\s]?\s*(\d{9,11})\b/i;

/** PostgreSQL `text` rejects NUL (0x00); strip from OCR strings before persist. */
export function sanitizeOcrDbText(
  value: string | null | undefined,
): string | null {
  if (value == null) return null;
  const cleaned = value.replace(/\0/g, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function isImageMimeType(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith("image/");
}

export function extractPrescriptionOcrFromText(text: string): PrescriptionOcrExtraction {
  const safeText = sanitizeOcrDbText(text) ?? "";
  const emails = safeText.match(EMAIL_RE) ?? [];
  const rppsMatch = safeText.match(RPPS_RE);
  const doctorName = guessDoctorName(safeText);

  return {
    rawText: safeText.length > 0 ? safeText.slice(0, 50_000) : null,
    extractedDoctorName: doctorName,
    extractedDoctorEmail: emails[0]?.toLowerCase() ?? null,
    extractedRpps: rppsMatch?.[1] ?? null,
    extractedPatientName: null,
    confidence: {
      doctorEmail: emails.length > 0 ? 0.6 : 0,
      doctorName: doctorName ? 0.4 : 0,
    },
  };
}

function guessDoctorName(text: string): string | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 20)) {
    if (/^dr\.?\s/i.test(line) || /^docteur\s/i.test(line)) {
      return sanitizeOcrDbText(line.slice(0, 200));
    }
  }
  return null;
}

async function fetchDocumentBytes(
  storageKey: string,
): Promise<Uint8Array | null> {
  try {
    const url = await r2PresignedGetUrl(storageKey, 300);
    const res = await fetch(url);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch (err) {
    console.warn("[mockPrescriptionOcrProvider] fetch failed:", err);
    return null;
  }
}

function bytesToSearchableText(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

/**
 * Mock OCR provider for PR B — scans document bytes for email/RPPS patterns.
 * Override with PRESCRIPTION_OCR_MOCK_EMAIL / PRESCRIPTION_OCR_MOCK_NAME in dev.
 */
export async function runMockPrescriptionOcr(input: {
  storageKey: string;
  mimeType: string;
}): Promise<PrescriptionOcrExtraction> {
  const mockEmail = (Deno.env.get("PRESCRIPTION_OCR_MOCK_EMAIL") || "").trim();
  const mockName = (Deno.env.get("PRESCRIPTION_OCR_MOCK_NAME") || "").trim();

  if (mockEmail || mockName) {
    return {
      rawText: null,
      extractedDoctorName: mockName || null,
      extractedDoctorEmail: mockEmail.toLowerCase() || null,
      extractedRpps: null,
      extractedPatientName: null,
      confidence: { doctorEmail: mockEmail ? 1 : 0, doctorName: mockName ? 1 : 0 },
    };
  }

  // Photo scans are binary — mock OCR cannot read pixels; do not UTF-8-decode.
  if (isImageMimeType(input.mimeType)) {
    return {
      rawText: null,
      extractedDoctorName: null,
      extractedDoctorEmail: null,
      extractedRpps: null,
      extractedPatientName: null,
      confidence: null,
    };
  }

  const bytes = await fetchDocumentBytes(input.storageKey);
  if (!bytes?.length) {
    return {
      rawText: null,
      extractedDoctorName: null,
      extractedDoctorEmail: null,
      extractedRpps: null,
      extractedPatientName: null,
      confidence: null,
    };
  }

  const text = bytesToSearchableText(bytes);
  return extractPrescriptionOcrFromText(text);
}
