/**
 * Human-readable labels for prescription notifications (no clinical detail).
 */

export interface PrescriptionKindInput {
  prescriptionType?: string | null;
  recurrenceType?: string | null;
}

export function formatPrescriptionKindLabel(
  input: PrescriptionKindInput,
): string {
  const type = (input.prescriptionType ?? "normal").toLowerCase();
  const recurrence = (input.recurrenceType ?? "one_off").toLowerCase();

  const typeLabel = type === "secure" ? "secured e-prescription" : "e-prescription";
  const recurrenceLabel = recurrence === "recurring" ? "recurring" : "one-off";

  return `${recurrenceLabel} ${typeLabel}`;
}
