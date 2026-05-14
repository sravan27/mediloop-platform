/**
 * Frontend PR 1 — badge for a recurring-plan lifecycle status (active,
 * paused, ended, cancelled).
 *
 * Used by the "active recurring plan" strip on the prescription detail
 * page. The colour mapping is deliberately conservative — we do NOT
 * paint paused/ended as destructive. They're informational facts.
 */

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import type { RecurringPlanStatus } from "@/services/prescriptionsApi";
import { RECURRING_PLAN_COPY } from "@/lib/adherence/adherenceCopy";

type Variant = React.ComponentProps<typeof Badge>["variant"];

const INTENT_TO_VARIANT: Record<
  (typeof RECURRING_PLAN_COPY)[RecurringPlanStatus]["intent"],
  Variant
> = {
  neutral: "success",
  info: "secondary",
  warning: "default",
  critical: "destructive",
};

export interface RecurringPlanBadgeProps {
  status: RecurringPlanStatus | string;
  className?: string;
}

export function RecurringPlanBadge({
  status,
  className,
}: RecurringPlanBadgeProps) {
  const known = status in RECURRING_PLAN_COPY
    ? (status as RecurringPlanStatus)
    : null;
  if (!known) {
    return (
      <Badge variant="outline" className={className} data-plan-status={status}>
        {status}
      </Badge>
    );
  }
  const entry = RECURRING_PLAN_COPY[known];
  return (
    <Badge
      variant={INTENT_TO_VARIANT[entry.intent]}
      className={className}
      data-plan-status={status}
    >
      {entry.label}
    </Badge>
  );
}
