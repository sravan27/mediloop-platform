/**
 * Normalize phone input for API/storage without external parsers:
 * - trims whitespace
 * - collapses duplicate leading "+" prefixes
 * - empty/whitespace → null
 */
export function normalizePhoneNumber(
  raw: string | null | undefined,
): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;

  let candidate = trimmed.replace(/\s+/g, " ");
  if (candidate.startsWith("++")) {
    candidate = `+${candidate.replace(/^\++/, "")}`;
  }

  return candidate.length > 0 ? candidate : null;
}

/** Safe onChange wrapper for react-phone-number-input. */
export function normalizePhoneInputValue(value: string | undefined): string {
  return normalizePhoneNumber(value) ?? "";
}
