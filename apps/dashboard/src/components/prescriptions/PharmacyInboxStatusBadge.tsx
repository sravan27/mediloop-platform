/**
 * Frontend PR 2 — badge for a pharmacy-inbox row status.
 *
 * Mirrors the small, role-neutral palette used by
 * `PrescriptionStatusBadge` (PR 1) so the two surfaces look cohesive
 * when a pharmacist toggles between the prescriptions list and the
 * inbox list.
 */

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import type { PharmacyInboxStatus } from "@/services/pharmacyApi";

type Variant = React.ComponentProps<typeof Badge>["variant"];

const STATUS_TO_VARIANT: Record<PharmacyInboxStatus, Variant> = {
  received: "secondary",
  accepted: "default",
  rejected: "destructive",
  preparing: "default",
  ready: "success",
  dispensed: "success",
  cancelled: "destructive",
};

const STATUS_TO_LABEL: Record<PharmacyInboxStatus, string> = {
  received: "Received",
  accepted: "Accepted",
  rejected: "Rejected",
  preparing: "Preparing",
  ready: "Ready",
  dispensed: "Dispensed",
  cancelled: "Cancelled",
};

export interface PharmacyInboxStatusBadgeProps {
  status: PharmacyInboxStatus | string;
  className?: string;
}

export function PharmacyInboxStatusBadge({
  status,
  className,
}: PharmacyInboxStatusBadgeProps) {
  const known = status in STATUS_TO_VARIANT
    ? (status as PharmacyInboxStatus)
    : null;
  if (!known) {
    return (
      <Badge variant="outline" className={className} data-inbox-status={status}>
        {status}
      </Badge>
    );
  }
  return (
    <Badge
      variant={STATUS_TO_VARIANT[known]}
      className={className}
      data-inbox-status={status}
    >
      {STATUS_TO_LABEL[known]}
    </Badge>
  );
}
