import { format } from "date-fns";

import type { ApiPrescription } from "@/services/prescriptionsApi";

function formatPrescriptionDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    return format(new Date(iso), "PP");
  } catch {
    return null;
  }
}

/** Patient-facing label for a signed e-prescription (dropdown, summaries). */
export function formatPrescriptionOptionLabel(rx: ApiPrescription): string {
  const parts: string[] = [];
  const prescriber = rx.prescriberDisplayName?.trim();
  if (prescriber) parts.push(prescriber);
  const context = rx.clinicalContext?.trim();
  if (context) parts.push(context);
  const date = formatPrescriptionDate(rx.signedAt ?? rx.createdAt);
  if (date) parts.push(date);
  if (parts.length === 0) {
    return `Prescription (${rx.status.replace(/_/g, " ")})`;
  }
  return parts.join(" · ");
}

/** Short label when only id, status, and signedAt are available (linked upload). */
export function formatLinkedPrescriptionLabel(input: {
  status: string;
  signedAt: string | null;
}): string {
  const date = formatPrescriptionDate(input.signedAt);
  const statusLabel = input.status.replace(/_/g, " ");
  return date ? `${statusLabel} · ${date}` : statusLabel;
}
