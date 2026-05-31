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

export function extractPrescriptionOcrFromText(
  text: string,
): PrescriptionOcrExtraction {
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
