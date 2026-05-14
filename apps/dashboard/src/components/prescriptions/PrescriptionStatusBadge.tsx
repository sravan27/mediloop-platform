/**
 * Frontend PR 1 — read-only status badge for `prescriptions.status`.
 *
 * Keeps colour + label centralised so the prescription list and detail
 * pages stay visually consistent. The Mediloop `Badge` primitive only
 * defines a handful of variants (default / secondary / destructive /
 * success / outline), so we map each backend status onto one of those.
 *
 * Doctor-side wording is intentionally clinical-neutral — "Signed",
 * "Active", "Cancelled" — never anything that could read as an
 * accusation against the patient.
 */

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import type { PrescriptionStatus } from "@/services/prescriptionsApi";

type Variant = React.ComponentProps<typeof Badge>["variant"];

const STATUS_TO_VARIANT: Record<PrescriptionStatus, Variant> = {
  draft: "secondary",
  clinically_validated: "secondary",
  signed: "success",
  active: "success",
  completed: "default",
  cancelled: "destructive",
  expired: "secondary",
};

const STATUS_TO_LABEL: Record<PrescriptionStatus, string> = {
  draft: "Draft",
  clinically_validated: "Clinically validated",
  signed: "Signed",
  active: "Active",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
};

export interface PrescriptionStatusBadgeProps {
  status: PrescriptionStatus | string;
  className?: string;
}

export function PrescriptionStatusBadge({
  status,
  className,
}: PrescriptionStatusBadgeProps) {
  const known = status in STATUS_TO_VARIANT
    ? (status as PrescriptionStatus)
    : null;
  const variant: Variant = known ? STATUS_TO_VARIANT[known] : "outline";
  const label = known ? STATUS_TO_LABEL[known] : status;
  return (
    <Badge variant={variant} className={className} data-status={status}>
      {label}
    </Badge>
  );
}
