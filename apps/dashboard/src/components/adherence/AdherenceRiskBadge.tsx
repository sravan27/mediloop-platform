/**
 * Frontend PR 3 — badge for an adherence risk level.
 *
 * Pulls every user-facing string from `adherenceCopy.ts` so the
 * audited copy + banned-term guard apply automatically. Visual mapping
 * is deliberately conservative — `red` uses the destructive variant
 * but the label still describes *the data*, not the patient.
 */

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import {
  ADHERENCE_RISK_COPY,
  getAdherenceCopy,
  type AdherenceRiskLevel,
} from "@/lib/adherence/adherenceCopy";

type Variant = React.ComponentProps<typeof Badge>["variant"];

const INTENT_TO_VARIANT: Record<
  (typeof ADHERENCE_RISK_COPY)[AdherenceRiskLevel]["intent"],
  Variant
> = {
  neutral: "success",
  info: "secondary",
  warning: "default",
  critical: "destructive",
};

export interface AdherenceRiskBadgeProps {
  level: AdherenceRiskLevel | string | null | undefined;
  className?: string;
}

export function AdherenceRiskBadge({
  level,
  className,
}: AdherenceRiskBadgeProps) {
  const copy = getAdherenceCopy(level);
  const variant = INTENT_TO_VARIANT[copy.intent];
  return (
    <Badge
      variant={variant}
      className={className}
      data-adherence-level={level ?? "unscored"}
      title={copy.shortDescription}
    >
      {copy.label}
    </Badge>
  );
}
