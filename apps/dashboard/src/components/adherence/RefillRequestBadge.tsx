/**
 * Frontend PR 3 — badge for a refill-request status.
 * Audited wording pulled from `REFILL_REQUEST_COPY` in `adherenceCopy.ts`.
 */

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { REFILL_REQUEST_COPY } from "@/lib/adherence/adherenceCopy";
import type { RefillRequestStatus } from "@/services/recurringApi";

type Variant = React.ComponentProps<typeof Badge>["variant"];

const INTENT_TO_VARIANT: Record<
  "neutral" | "info" | "warning" | "critical",
  Variant
> = {
  neutral: "success",
  info: "secondary",
  warning: "default",
  critical: "destructive",
};

export interface RefillRequestBadgeProps {
  status: RefillRequestStatus | string;
  className?: string;
}

export function RefillRequestBadge({
  status,
  className,
}: RefillRequestBadgeProps) {
  const known = status in REFILL_REQUEST_COPY
    ? (status as RefillRequestStatus)
    : null;
  if (!known) {
    return (
      <Badge variant="outline" className={className} data-refill-status={status}>
        {status}
      </Badge>
    );
  }
  const copy = REFILL_REQUEST_COPY[known];
  return (
    <Badge
      variant={INTENT_TO_VARIANT[copy.intent]}
      className={className}
      data-refill-status={status}
    >
      {copy.label}
    </Badge>
  );
}
