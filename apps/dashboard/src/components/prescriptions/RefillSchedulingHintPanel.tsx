/**
 * Read-only refill / reminder scheduling estimates (no notification actions).
 */

import { Badge } from "@/components/ui/badge";
import {
  formatSchedulingDate,
  schedulingConfidenceClass,
  schedulingConfidenceLabel,
  type ApiRefillSchedulingHint,
} from "@/lib/prescriptions/refillSchedulingDisplay";

type Props = {
  hint: ApiRefillSchedulingHint | null | undefined;
  loading?: boolean;
  compact?: boolean;
};

export function RefillSchedulingHintPanel({
  hint,
  loading,
  compact,
}: Props) {
  if (loading) {
    return (
      <p className="text-xs text-muted-foreground" data-testid="scheduling-hint-loading">
        Calculating schedule…
      </p>
    );
  }
  if (!hint) return null;

  return (
    <div
      className={`rounded-md border border-dashed border-slate-200 bg-slate-50/80 ${
        compact ? "p-2 text-xs" : "p-3 text-sm"
      }`}
      data-testid="refill-scheduling-hint"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-800">Schedule estimate</span>
        <Badge
          variant="secondary"
          className={schedulingConfidenceClass(hint.confidence)}
          data-testid="scheduling-confidence-badge"
        >
          {schedulingConfidenceLabel(hint.confidence)}
        </Badge>
        {hint.manualReviewRequired ? (
          <span className="text-amber-700" data-testid="scheduling-manual-review">
            Manual review recommended
          </span>
        ) : null}
      </div>
      <dl className="grid gap-1 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Est. run-out</dt>
          <dd data-testid="scheduling-run-out">
            {formatSchedulingDate(hint.estimatedRunOutDate)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Next refill due</dt>
          <dd data-testid="scheduling-refill-due">
            {formatSchedulingDate(hint.nextRefillDueDate)}
          </dd>
        </div>
        {hint.nextCycleEligibleDate ? (
          <div>
            <dt className="text-muted-foreground">Cycle eligibility</dt>
            <dd>{formatSchedulingDate(hint.nextCycleEligibleDate)}</dd>
          </div>
        ) : null}
        {hint.daysSupply != null ? (
          <div>
            <dt className="text-muted-foreground">Days supply</dt>
            <dd>{hint.daysSupply}</dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        Estimates only — notifications and automatic refills are not enabled in this release.
      </p>
    </div>
  );
}
