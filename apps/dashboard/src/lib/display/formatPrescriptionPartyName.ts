/**
 * Prefer server-provided display names; fall back to a short non-UUID hint.
 */
export function formatPrescriptionPartyName(options: {
  displayName?: string | null;
  userId: string;
  unknownLabel?: string;
}): string {
  const name = options.displayName?.trim();
  if (name) return name;

  const id = options.userId?.trim();
  if (!id) return options.unknownLabel ?? "Unknown";

  return options.unknownLabel ?? "Name unavailable";
}
